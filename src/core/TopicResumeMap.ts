/**
 * TopicResumeMap — Persistent mapping from Telegram topic IDs to Claude session UUIDs.
 *
 * Before killing an idle interactive session, the system persists the Claude
 * session UUID so it can be resumed when the next message arrives on that topic.
 * This avoids cold-starting sessions (rebuilding context from topic history)
 * and provides seamless conversational continuity.
 *
 * Storage: {stateDir}/topic-resume-map.json
 * Entries auto-prune after 24 hours.
 */

import { isSafeSessionRef } from './claudeResumeTranscript.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { findRolloutFileSync, codexHomeFromConfig } from '../providers/adapters/openai-codex/observability/sessionPaths.js';
import { findGeminiSessionFileSync } from '../providers/adapters/gemini-cli/observability/sessionPaths.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { claudeConfigHomes } from './claudeResumeTranscript.js';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';

/** §8 provenance tag — gates the none-loss claim (TOPIC-PROFILE-SPEC §7/§8). */
export type ResumeProvenance = 'hook' | 'mtime-fallback';

export interface ResumeEntry {
  uuid: string;
  savedAt: string;
  sessionName: string;
  /**
   * §8 framework tag. Untagged legacy entries are grandfathered as
   * 'claude-code' (provably safe — this map has only ever captured Claude
   * JSONL UUIDs) and tagged lazily on the next write.
   */
  framework?: string;
  /** Untagged legacy entries grandfather as 'hook' (same provable basis). */
  provenance?: ResumeProvenance;
  /**
   * §8 — "remove" means PARK, not delete: parked entries are ignored by
   * resolution (get() returns null) but recoverable by the §10.4 breaker
   * revert / §10.3 undo via unpark(). Holds the parking reason.
   */
  parked?: string | null;
}

/**
 * Account-move continuity repair §1: a framework slot. The Claude slot is
 * stored in the entry's top-level (legacy) fields, so an older build that is
 * rolled back still reads and writes every Claude id; every other framework's
 * slot lives under `slots[framework]`, which an older build ignores.
 */
export interface ResumeSlot {
  uuid: string;
  savedAt: string;
  sessionName: string;
  provenance?: ResumeProvenance | 'fence';
  parked?: string | null;
  /** The subscription-pool account the session ran on (its login home holds the transcript). */
  accountId?: string;
  /**
   * Account-move continuity §1 (strict Codex path): the id a spawn attempted
   * to resume and failed on. The strict path throws without a failure event
   * and keeps the id on purpose for recovery, so the slot is parked (never
   * deleted) on the topic's NEXT spawn when this still matches its id.
   */
  failedAttempt?: { uuid: string; sessionName: string; at: string };
}

/** Stored per topic: legacy top-level fields = the claude-code slot; `slots` = the others. */
interface StoredEntry extends Partial<ResumeEntry> {
  accountId?: string;
  failedAttempt?: ResumeSlot['failedAttempt'];
  slots?: { [framework: string]: ResumeSlot };
}

interface ResumeMap {
  [topicId: string]: StoredEntry;
}

/** Frameworks this map keeps a slot for (others keep no resume id here, as before). */
export const RESUME_SLOT_FRAMEWORKS = [CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK] as const;
export type ResumeSlotFramework = (typeof RESUME_SLOT_FRAMEWORKS)[number];
const CLAUDE: ResumeSlotFramework = CLAUDE_CODE_FRAMEWORK;
/** Reserved key for file-level metadata (never a topic id). */
const META_KEY = '__meta__';

function isSlotFramework(fw: string | null | undefined): fw is ResumeSlotFramework {
  return fw === CLAUDE_CODE_FRAMEWORK || fw === CODEX_CLI_FRAMEWORK;
}

/** Resolve a pool account id to that account's login home for a framework (null = unknown). */
export type AccountHomeResolver = (accountId: string, framework: string) => string | null;

/**
 * §8 resume-writer gate (TOPIC-PROFILE-SPEC round-3 adversarial): EVERY
 * writer — the beforeSessionKill listener, the 60s heartbeat
 * (refreshResumeMappings), the 8s post-spawn proactive save, and the
 * shutdown/refresh-route saves — funnels through save()/refreshResumeMappings,
 * so a single gate at this chokepoint covers all four structurally. The gate
 * refuses a write for a topic whose resolved profile framework is not
 * claude-code, or whose topic is under an active mid-framework-switch
 * suppression marker. Without it, the heartbeat would re-poison the map
 * within a minute of a framework switch.
 */
export type ResumeWriteGate = (topicId: number, framework: string) => { allowed: boolean; reason?: string };

/** Entries older than 24 hours are pruned */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export class TopicResumeMap {
  private filePath: string;
  private projectDir: string;
  private tmuxPath: string;
  private writeGate: ResumeWriteGate | null = null;
  private accountHome: AccountHomeResolver | null = null;

  constructor(stateDir: string, projectDir: string, tmuxPath?: string) {
    this.filePath = path.join(stateDir, 'topic-resume-map.json');
    this.projectDir = projectDir;
    this.tmuxPath = tmuxPath || 'tmux';
  }

  /**
   * Compute the Claude Code project directory name for this project.
   * Claude Code hashes the project path by replacing '/' with '-' and
   * stripping dots — e.g. /Users/foo/.bar/baz → -Users-foo--bar-baz
   */
  private claudeProjectDirName(): string {
    return this.projectDir.replace(/[\/\.]/g, '-');
  }

  /**
   * Get the full path to this project's Claude JSONL directory.
   */
  private claudeProjectJsonlDir(): string {
    return path.join(os.homedir(), '.claude', 'projects', this.claudeProjectDirName());
  }

  /**
   * Discover the Claude session UUID from the most recent JSONL file
   * in THIS project's .claude/projects/ directory.
   *
   * Scoped to the current project to avoid cross-project UUID contamination.
   */
  findClaudeSessionUuid(): string | null {
    const projectJsonlDir = this.claudeProjectJsonlDir();

    if (!fs.existsSync(projectJsonlDir)) return null;

    try {
      let latestFile: { name: string; mtime: number } | null = null;

      const files = fs.readdirSync(projectJsonlDir);
      for (const file of files) {
        if (!file.endsWith('.jsonl')) continue;
        const filePath = path.join(projectJsonlDir, file);
        try {
          const fileStat = fs.statSync(filePath);
          if (!latestFile || fileStat.mtimeMs > latestFile.mtime) {
            latestFile = { name: file, mtime: fileStat.mtimeMs };
          }
        } catch {
          // Skip inaccessible files
        }
      }

      if (!latestFile) return null;

      // Extract UUID from filename (format: {uuid}.jsonl)
      const basename = path.basename(latestFile.name, '.jsonl');
      // Validate UUID format (8-4-4-4-12)
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(basename)) {
        return basename;
      }
    } catch {
      // Silent failure — can't read Claude projects dir
    }

    return null;
  }

  /**
   * Find the Claude session UUID for a specific tmux session.
   *
   * Only uses the authoritative claudeSessionId from hook events.
   * The mtime-based heuristic was removed because it causes cross-topic
   * contamination when multiple sessions are active — it always picks
   * the most recent JSONL file regardless of which session it belongs to.
   */
  findUuidForSession(tmuxSession: string, claudeSessionId?: string, framework?: string, accountId?: string): string | null {
    if (claudeSessionId && this.jsonlExists(claudeSessionId, framework, accountId)) {
      return claudeSessionId;
    }

    // No authoritative source — refuse to guess. Better to fall back
    // to thread history than resume the wrong conversation.
    return null;
  }

  /**
   * Install the §8 profile write-gate (TOPIC-PROFILE-SPEC). All writers are
   * gated at this single chokepoint — the heartbeat, the kill listener, the
   * post-spawn save and the shutdown saves all land in save()/
   * refreshResumeMappings. No gate installed ⇒ today's behavior (ungated).
   */
  setWriteGate(gate: ResumeWriteGate | null): void {
    this.writeGate = gate;
  }

  /** Account-move continuity §1: resolve the recorded account's login home for the existence check. */
  setAccountHomeResolver(resolver: AccountHomeResolver | null): void {
    this.accountHome = resolver;
  }

  private gateAllows(topicId: number, framework: string = CLAUDE): boolean {
    if (!this.writeGate) return true;
    try {
      return this.writeGate(topicId, framework).allowed;
    } catch {
      // A broken gate must not silence resume capture (the safe direction
      // for an ungateable read is today's behavior).
      return true;
    }
  }

  /**
   * Persist a resume mapping before killing an idle session, into the slot of
   * the session's framework (account-move continuity §1). An untagged caller
   * writes the claude-code slot and is gated as a claude-code write, so it can
   * never touch a Codex id. Frameworks with no slot are not saved, as before.
   * A refused (gated) write is a silent no-op — the gate's caller owns disclosure.
   * Returns whether the slot now holds the id.
   */
  save(
    topicId: number,
    uuid: string,
    sessionName: string,
    provenance: ResumeProvenance | 'fence' = 'hook',
    framework: string = CLAUDE,
    accountId?: string,
  ): boolean {
    // It came from a hook event: never store what could become a flag or a path at the next launch.
    if (!isSafeSessionRef(uuid)) { console.warn(`[TopicResumeMap] refused a resume id for topic ${topicId}`); return false; }
    if (!isSlotFramework(framework)) return false;
    if (!this.gateAllows(topicId, framework)) return false;
    const map = this.load();
    this.writeSlot(map, String(topicId), framework, {
      uuid,
      savedAt: new Date().toISOString(),
      sessionName,
      provenance,
      ...(accountId ? { accountId } : {}),
    });
    this.prune(map, new Set());
    return this.persist(map, 'save');
  }

  /**
   * The claude-code slot's resume id (untyped callers have only ever meant
   * Claude: this map held only Claude ids before slots). Null when absent,
   * parked, expired, or the transcript no longer exists.
   */
  get(topicId: number): string | null {
    return this.getForFramework(topicId, CLAUDE);
  }

  /**
   * §8 last-line guard: the spawn path reads the slot of the resolved
   * framework only; a framework with no slot has no resume id here.
   */
  getForFramework(topicId: number, resolvedFramework: string): string | null {
    if (!isSlotFramework(resolvedFramework)) return null;
    const slot = this.readSlot(this.load(), String(topicId), resolvedFramework);
    if (!slot) return null;
    // §8 — parked slots are ignored by resolution (recoverable via unpark).
    if (slot.parked) return null;
    // Resume Follows the Account §3.3: a pointer saved by the removed
    // newest-file guess was never trustworthy. Ignore it; it expires on its own.
    if (slot.provenance === 'mtime-fallback') return null;
    if (Date.now() - new Date(slot.savedAt).getTime() > MAX_AGE_MS) return null;
    // Verify the transcript still exists, in the slot framework's layout and
    // in the recorded account's home first.
    if (!this.jsonlExists(slot.uuid, resolvedFramework, slot.accountId)) return null;
    return slot.uuid;
  }

  /**
   * §8 provenance read for a slot (default: claude-code). Untagged legacy
   * entries grandfather as 'hook'.
   */
  getProvenance(topicId: number, framework: string = CLAUDE): ResumeProvenance | 'fence' | null {
    if (!isSlotFramework(framework)) return null;
    const slot = this.readSlot(this.load(), String(topicId), framework);
    if (!slot || slot.parked) return null;
    return slot.provenance ?? 'hook';
  }

  /** Raw claude-code slot (parked included) for the §8 park/un-park machinery. */
  getEntryRaw(topicId: number): ResumeEntry | null {
    const slot = this.readSlot(this.load(), String(topicId), CLAUDE);
    if (!slot) return null;
    return {
      uuid: slot.uuid,
      savedAt: slot.savedAt,
      sessionName: slot.sessionName,
      framework: CLAUDE,
      ...(slot.provenance && slot.provenance !== 'fence' ? { provenance: slot.provenance } : {}),
      parked: slot.parked ?? null,
    };
  }

  /** Raw slot of any framework (parked included), with its recorded account. */
  getSlotRaw(topicId: number, framework: string): ResumeSlot | null {
    if (!isSlotFramework(framework)) return null;
    return this.readSlot(this.load(), String(topicId), framework);
  }

  /** §8 — "remove" means PARK, not delete (deletion destroys the cheap recovery). */
  park(topicId: number, reason: string, framework: string = CLAUDE): void {
    if (!isSlotFramework(framework)) return;
    const map = this.load();
    const key = String(topicId);
    const slot = this.readSlot(map, key, framework);
    if (!slot || slot.parked) return;
    this.writeSlot(map, key, framework, { ...slot, parked: reason });
    if (!this.persist(map, 'park')) {
      DegradationReporter.getInstance().report({
        feature: 'TopicResumeMap.park',
        primary: "Park a topic's resume entry so resolution ignores it (§8 mid-framework-switch suppression)",
        fallback: 'The entry stays live on disk — resolution keeps returning the old resume UUID',
        reason: 'Park write failed',
        impact: 'A framework switch may resume the previous framework\'s transcript on the next spawn (the exact poisoning the park exists to prevent)',
      });
    }
  }

  /** §10.4 revert / §10.3 undo — un-park a slot. Returns true when un-parked. */
  unpark(topicId: number, framework: string = CLAUDE): boolean {
    if (!isSlotFramework(framework)) return false;
    const map = this.load();
    const key = String(topicId);
    const slot = this.readSlot(map, key, framework);
    if (!slot?.parked) return false;
    this.writeSlot(map, key, framework, { ...slot, parked: null });
    // @silent-fallback-ok: not silent — the write failure is logged by persist()
    // and SURFACED to the caller via the boolean return; the §10.4 revert /
    // §10.3 undo paths own disclosure of an undo that did not land.
    return this.persist(map, 'unpark');
  }

  /**
   * Account-move continuity §1: with no framework, clear EVERY slot of the
   * topic — every caller that means "start this topic fresh" relies on that
   * (a team-access change must never resume the old audience's conversation;
   * the context-exhaustion death-loop guards; framework switches). With a
   * framework, clear that one slot.
   */
  remove(topicId: number, framework?: string): void {
    const map = this.load();
    const key = String(topicId);
    if (!map[key]) return;
    if (framework === undefined) {
      delete map[key];
    } else {
      if (!isSlotFramework(framework)) return;
      this.writeSlot(map, key, framework, null);
    }
    this.persist(map, 'remove');
  }

  /** Strict Codex path: note that a resume of this slot's id failed (the slot itself is kept). */
  markFailedAttempt(topicId: number, framework: string, uuid: string, sessionName: string): void {
    if (!isSlotFramework(framework)) return;
    const map = this.load();
    const key = String(topicId);
    const slot = this.readSlot(map, key, framework);
    if (!slot || slot.uuid !== uuid) return;
    this.writeSlot(map, key, framework, { ...slot, failedAttempt: { uuid, sessionName, at: new Date().toISOString() } });
    this.persist(map, 'mark-failed-attempt');
  }

  /**
   * On the topic's next spawn: when the slot still holds an id whose resume
   * failed, park it (recoverable via unpark) and return the parked id so the
   * caller starts fresh and reports it; null when there is nothing to park.
   */
  parkFailedAttempt(topicId: number, framework: string): string | null {
    if (!isSlotFramework(framework)) return null;
    const map = this.load();
    const key = String(topicId);
    const slot = this.readSlot(map, key, framework);
    if (!slot?.failedAttempt || slot.parked || slot.failedAttempt.uuid !== slot.uuid) return null;
    this.writeSlot(map, key, framework, { ...slot, parked: 'resume-failed' });
    this.persist(map, 'park-failed-attempt');
    return slot.uuid;
  }

  /**
   * Account-move continuity §1: one-time import of legacy CodexResumeMap entries
   * into EMPTY codex-cli slots, run only at the first conversion (recorded as
   * `codexImportDoneAt`, so a slot cleared later is never refilled). Returns the
   * topics imported and skipped, or null when it already ran.
   */
  importCodexEntriesOnce(
    entries: Array<{ topicKey: string; rolloutId: string; sessionName: string; savedAt: string; parked?: boolean }>,
    nowMs: number = Date.now(),
  ): { imported: string[]; skipped: string[] } | null {
    const map = this.load();
    const meta = ((map as Record<string, unknown>)[META_KEY] ?? {}) as { codexImportDoneAt?: string };
    if (meta.codexImportDoneAt) return null;
    const imported: string[] = [];
    const skipped: string[] = [];
    let gateRefused = false;
    for (const e of entries) {
      const n = Number(e.topicKey);
      const fresh = nowMs - new Date(e.savedAt).getTime() <= MAX_AGE_MS;
      if (!Number.isFinite(n) || e.parked || !fresh || !isSafeSessionRef(e.rolloutId)) { skipped.push(e.topicKey); continue; }
      if (this.readSlot(map, e.topicKey, CODEX_CLI_FRAMEWORK)) { skipped.push(e.topicKey); continue; }
      // A write gate refusing (mid framework switch) is temporary: leave the import open for that topic.
      if (!this.gateAllows(n, CODEX_CLI_FRAMEWORK)) { skipped.push(e.topicKey); gateRefused = true; continue; }
      if (!this.jsonlExists(e.rolloutId, CODEX_CLI_FRAMEWORK)) { skipped.push(e.topicKey); continue; }
      this.writeSlot(map, e.topicKey, CODEX_CLI_FRAMEWORK, {
        uuid: e.rolloutId, savedAt: e.savedAt, sessionName: e.sessionName, provenance: 'fence',
      });
      imported.push(e.topicKey);
    }
    // Done only when no entry was held back by a temporary gate refusal; the next
    // run retries those (an imported slot is occupied by then, so nothing doubles).
    if (!gateRefused) (map as Record<string, unknown>)[META_KEY] = { ...meta, codexImportDoneAt: new Date(nowMs).toISOString() };
    if (imported.length > 0 || !gateRefused) this.persist(map, 'import');
    return { imported, skipped };
  }

  /**
   * The names of the tmux sessions whose active pane exists and is not dead,
   * read with ONE tmux call for every session.
   *
   * This used to be one `display-message` per topic session, each a
   * synchronous subprocess on the server's main thread, every minute: the
   * largest single source of subprocess spawns in a profile of a loaded server
   * (2026-11-13). `list-sessions` evaluates the same pane formats against each
   * session's active pane, so the answer per session is the one
   * `display-message -t =name:` gave: compared on 40 live single-window
   * sessions, 4 of them with a dead pane, and on a throwaway server with a
   * three-window session whose current window has two panes (both forms give
   * the active pane of the current window), tmux 3.7c.
   *
   * The separator is `||`, as it was in the per-session probe, and NOT a tab:
   * a tmux client that is not flagged UTF-8 (no TMUX and no UTF-8 locale in its
   * environment, e.g. a server started by launchd directly) replaces
   * non-printable characters in what it prints with `_`, which would turn every
   * line into one field and every session into "not live" without any error.
   * A line is read from the right, so a `||` inside a session name is harmless.
   *
   * Any failure (no tmux server, a timeout, a non-zero exit) reads as "no live
   * panes": the heartbeat then writes nothing and every mapping is kept, the
   * same direction a failed per-session probe took.
   */
  private readLivePanes(): Set<string> {
    const live = new Set<string>();
    const probe = withSyncOp(() => spawnSync(this.tmuxPath, ['list-sessions', '-F', '#{session_name}||#{pane_id}||#{pane_dead}'], {
      encoding: 'utf-8',
      timeout: 5000,
    }));
    if (probe.status !== 0) return live;
    let lines = 0;
    let parsed = 0;
    for (const line of String(probe.stdout ?? '').split('\n')) {
      if (!line.trim()) continue;
      lines++;
      const deadAt = line.lastIndexOf('||');
      const paneAt = deadAt > 1 ? line.lastIndexOf('||', deadAt - 2) : -1;
      if (paneAt <= 0) continue;
      parsed++;
      const name = line.slice(0, paneAt);
      const paneId = line.slice(paneAt + 2, deadAt);
      const paneDead = line.slice(deadAt + 2).trim();
      if (paneId && paneDead !== '1') live.add(name);
    }
    if (lines > 0 && parsed === 0 && !this.warnedUnreadableTmuxList) {
      // tmux answered, but in a shape this cannot read: without this line the
      // heartbeat would stop refreshing mappings with nothing to show for it.
      this.warnedUnreadableTmuxList = true;
      console.warn(`[TopicResumeMap] tmux list-sessions returned ${lines} line(s) in an unreadable shape; no resume mapping will be refreshed. First line: ${JSON.stringify(String(probe.stdout).split('\n')[0].slice(0, 120))}`);
    }
    return live;
  }
  private warnedUnreadableTmuxList = false;

  /**
   * Proactive resume heartbeat: update the topic→UUID mapping for all active
   * topic-linked sessions. Called periodically (e.g., every 60s).
   *
   * Records only the authoritative Claude session ID reported through hooks.
   * The former single-session "newest JSONL by mtime" guess is removed: on a
   * busy agent the newest transcript is an internal one-shot classifier call,
   * which poisoned resume pointers (Resume Follows the Account §3.3).
   *
   * @param topicSessions - Map of topicId → { sessionName, claudeSessionId? }
   */
  refreshResumeMappings(topicSessions: Map<number, { sessionName: string; claudeSessionId?: string; framework?: string; accountId?: string }>): void {
    try {
      if (!topicSessions || topicSessions.size === 0) return;

      const map = this.load();
      let updated = 0;

      // Count how many sessions have known UUIDs vs unknown
      const activeSessions: Array<{ topicId: number; sessionName: string; claudeSessionId?: string; framework?: string; accountId?: string }> = [];
      // Verify Claude is actually running in each pane. A crashed Claude keeps
      // its tmux session (remain-on-exit failed), so existence alone counted
      // dead panes as live: the pane must exist and not be dead.
      const livePanes = this.readLivePanes();
      for (const [topicId, info] of topicSessions) {
        if (!livePanes.has(info.sessionName)) continue;
        activeSessions.push({ topicId, sessionName: info.sessionName, claudeSessionId: info.claudeSessionId, framework: info.framework, accountId: info.accountId });
      }

      if (activeSessions.length === 0) return;

      for (const { topicId, sessionName, claudeSessionId, framework, accountId } of activeSessions) {
        // The slot of the session's own framework (untagged legacy sessions are
        // claude-code). A framework with no slot keeps no resume id here.
        const fw = framework ?? CLAUDE;
        if (!isSlotFramework(fw)) continue;
        // §8 writer gate, per framework: a Claude id is never written for a topic
        // resolved to another framework, a Codex id only for a Codex topic, and
        // nothing while a framework switch is in flight.
        if (!this.gateAllows(topicId, fw)) continue;

        // Authoritative only: the CLI reported its own session id via hooks and
        // its transcript exists in the session's own layout and account home. No
        // guess when it is missing — the existing slot is KEPT.
        // An untagged session keeps main's existence check across every layout
        // (its id is still written only to the claude-code slot, as before).
        if (!claudeSessionId || !this.jsonlExists(claudeSessionId, framework ?? undefined, accountId)) continue;
        const uuid: string = claudeSessionId;

        const topicKey = String(topicId);
        const existing = this.readSlot(map, topicKey, fw);

        // Update if the id changed, the slot doesn't exist, it is stale (>2 hours), or the account changed
        const entryAge = existing ? Date.now() - new Date(existing.savedAt).getTime() : Infinity;
        if (!existing || existing.uuid !== uuid || entryAge > 2 * 60 * 60 * 1000 || (accountId && existing.accountId !== accountId)) {
          this.writeSlot(map, topicKey, fw, {
            uuid,
            savedAt: new Date().toISOString(),
            sessionName,
            provenance: 'hook',
            ...(accountId ? { accountId } : {}),
          });
          updated++;
        }
      }

      if (updated > 0) {
        this.prune(map, new Set(activeSessions.map(s => String(s.topicId))));
        if (!this.persist(map, 'heartbeat')) console.error('[TopicResumeMap] Failed to save heartbeat');
      }
    } catch (err) {
      console.error('[TopicResumeMap] Resume heartbeat error:', err);
    }
  }

  private load(): ResumeMap {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as ResumeMap;
      }
    } catch {
      // Corrupted file — start fresh
    }
    return {};
  }

  private persist(map: ResumeMap, op: string): boolean {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(map, null, 2));
      return true;
    } catch (err) {
      console.error(`[TopicResumeMap] Failed to ${op}: ${err}`);
      return false;
    }
  }

  /**
   * Read a framework slot. The version is detected PER ENTRY: the claude-code
   * slot is the top-level legacy fields (when they carry an id and are tagged
   * claude-code or untagged); a legacy entry tagged with another framework is
   * that framework's slot; `slots[fw]` holds the rest.
   */
  private readSlot(map: ResumeMap, key: string, framework: ResumeSlotFramework): ResumeSlot | null {
    if (key === META_KEY) return null;
    const e = map[key];
    if (!e || typeof e !== 'object') return null;
    const topTag = e.framework ?? CLAUDE;
    if (e.uuid && e.savedAt && topTag === framework) {
      return {
        uuid: e.uuid,
        savedAt: e.savedAt,
        sessionName: e.sessionName ?? '',
        ...(e.provenance ? { provenance: e.provenance } : {}),
        parked: e.parked ?? null,
        ...(e.accountId ? { accountId: e.accountId } : {}),
        ...(e.failedAttempt ? { failedAttempt: e.failedAttempt } : {}),
      };
    }
    if (framework === CLAUDE) return null;
    const slot = e.slots?.[framework];
    return slot && slot.uuid && slot.savedAt ? slot : null;
  }

  /** Write (or clear, with null) one slot, leaving the other slots untouched. */
  private writeSlot(map: ResumeMap, key: string, framework: ResumeSlotFramework, slot: ResumeSlot | null): void {
    const prev: StoredEntry = map[key] ?? {};
    const next: StoredEntry = {};
    // Carry the existing slots forward (normalising a legacy non-Claude top level into slots).
    const slots: { [fw: string]: ResumeSlot } = { ...(prev.slots ?? {}) };
    const topTag = prev.framework ?? CLAUDE;
    let claude: ResumeSlot | null = null;
    if (prev.uuid && prev.savedAt) {
      const top: ResumeSlot = {
        uuid: prev.uuid, savedAt: prev.savedAt, sessionName: prev.sessionName ?? '',
        ...(prev.provenance ? { provenance: prev.provenance } : {}),
        parked: prev.parked ?? null,
        ...(prev.accountId ? { accountId: prev.accountId } : {}),
        ...(prev.failedAttempt ? { failedAttempt: prev.failedAttempt } : {}),
      };
      if (topTag === CLAUDE) claude = top; else if (!slots[topTag]) slots[topTag] = top;
    }
    if (framework === CLAUDE) claude = slot; else if (slot) slots[framework] = slot; else delete slots[framework];
    if (claude) {
      next.uuid = claude.uuid;
      next.savedAt = claude.savedAt;
      next.sessionName = claude.sessionName;
      next.framework = CLAUDE;
      if (claude.provenance && claude.provenance !== 'fence') next.provenance = claude.provenance;
      next.parked = claude.parked ?? null;
      if (claude.accountId) next.accountId = claude.accountId;
      if (claude.failedAttempt) next.failedAttempt = claude.failedAttempt;
    }
    if (Object.keys(slots).length > 0) next.slots = slots;
    if (!claude && !next.slots) delete map[key]; else map[key] = next;
  }

  /** Prune each slot by age; a topic with no slot left is deleted. Active topics are kept. */
  private prune(map: ResumeMap, active: Set<string>): void {
    const now = Date.now();
    for (const key of Object.keys(map)) {
      if (key === META_KEY || active.has(key)) continue;
      for (const fw of RESUME_SLOT_FRAMEWORKS) {
        const slot = this.readSlot(map, key, fw);
        if (slot && now - new Date(slot.savedAt).getTime() > MAX_AGE_MS) this.writeSlot(map, key, fw, null);
      }
    }
  }

  /** Default Codex home, defined as the spawn path's own default (account-move continuity §1). */
  static defaultCodexHome(): string {
    return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  }

  /**
   * Codex homes to check, in order: the recorded account's login home, then the
   * spawn path's default (CODEX_HOME when set), then the legacy lookup default
   * (`undefined`: the rollout lookup's own ~/.codex, which ignores CODEX_HOME),
   * so nothing main found is missed. Never every pool home.
   */
  private codexHomesFor(accountId?: string): Array<string | undefined> {
    const homes: Array<string | undefined> = [];
    if (accountId && this.accountHome) {
      try {
        const h = this.accountHome(accountId, CODEX_CLI_FRAMEWORK);
        if (h) homes.push(h);
      } catch {
        // @silent-fallback-ok: an unresolvable account falls back to the default home, the legacy behaviour.
      }
    }
    const envHome = process.env.CODEX_HOME;
    if (envHome && !homes.includes(envHome)) homes.push(envHome);
    const legacy = codexHomeFromConfig(undefined);
    if (!homes.includes(legacy)) homes.push(undefined);
    return homes;
  }

  /**
   * Check if a JSONL file exists for the given UUID in this project's directory.
   * Public alias for use by the resume heartbeat (Slack channel resume writes).
   */
  jsonlExistsPublic(uuid: string, framework?: string, accountId?: string): boolean {
    return this.jsonlExists(uuid, framework, accountId);
  }

  /**
   * Does a transcript exist for this id? `framework` selects the layout:
   * 'claude-code' checks Claude transcripts ONLY, 'codex-cli' the Codex rollout
   * archive only, 'gemini-cli' the Gemini session files only. With no framework
   * (an untagged caller) every layout is tried in the legacy order — Claude,
   * then the (now bounded, never-walking) Codex lookup, then Gemini.
   * A miss is an honest miss: the caller keeps its mapping and never
   * substitutes another transcript.
   */
  private jsonlExists(uuid: string, framework?: string, accountId?: string): boolean {
    if (!uuid) return false;
    const known = framework === 'claude-code' || framework === 'codex-cli' || framework === 'gemini-cli';
    if (!known || framework === 'claude-code') {
      if (this.claudeTranscriptExists(uuid)) return true;
      if (framework === 'claude-code') return false;
    }
    if (!known || framework === 'codex-cli') {
      // Codex: date-partitioned $CODEX_HOME/sessions/.../rollout-<ts>-<uuid>.jsonl.
      // Without this every codex session looks expired/missing and resume breaks
      // fleet-wide for codex agents (codex-compat root).
      // The recorded account's login home first, then the spawn path's default
      // home (CODEX_HOME || ~/.codex). Never every pool home.
      for (const home of this.codexHomesFor(accountId)) {
        try {
          if (findRolloutFileSync(uuid, home) !== null) return true;
        } catch {
          // Can't check this home — try the next.
        }
      }
      if (framework === 'codex-cli') return false;
    }
    // Gemini: ~/.gemini/tmp/<projectHash>/chats/session-<ts>-<short8>.json[l].
    // Without this every gemini session looks expired/missing and resume breaks
    // fleet-wide for gemini agents (the gemini analog of the codex-compat resume
    // root — apprenticeship Step 2 §4.0.1; the parallel TopicResumeMap the
    // harvest names alongside ThreadResumeMap).
    try {
      if (findGeminiSessionFileSync(uuid) !== null) return true;
    } catch {
      // Can't check the gemini layout — treat as not found.
    }
    return false;
  }

  /** Claude layouts only: this project's ~/.claude transcript dir, then every pooled login home. */
  private claudeTranscriptExists(uuid: string): boolean {
    if (!isSafeSessionRef(uuid)) return false;
    // Claude: flat <project-jsonl-dir>/<uuid>.jsonl.
    const jsonlPath = path.join(this.claudeProjectJsonlDir(), `${uuid}.jsonl`);
    try {
      if (fs.existsSync(jsonlPath)) return true;
    } catch (err) {
      // Can't check the Claude layout — try the pooled homes, but say so: a
      // transcript that exists yet reads as missing is how a live session's
      // resume entry gets expired out from under it.
      DegradationReporter.getInstance().report(
        this.transcriptCheckFailure('this project\'s ~/.claude transcript dir', err),
      );
    }
    // Claude, pooled logins: a session launched under a subscription-pool account
    // writes under ~/.claude-*/projects/<slug>/ (Resume Follows the Account §3.3).
    // Checking only ~/.claude made every pooled session look missing and sent
    // its id into the Codex archive walk.
    try {
      for (const home of claudeConfigHomes()) {
        if (fs.existsSync(path.join(home, 'projects', this.claudeProjectDirName(), `${uuid}.jsonl`))) return true;
      }
    } catch (err) {
      // Can't enumerate login folders — not found, and reported (same risk as above).
      DegradationReporter.getInstance().report(
        this.transcriptCheckFailure('the pooled ~/.claude-* login homes', err),
      );
    }
    return false;
  }

  /**
   * The degradation event for a Claude transcript check that ERRORS (not merely
   * misses): the caller reads the miss as "transcript gone" and may expire a live
   * session's resume entry. DegradationReporter applies a per-feature alert
   * cooldown, so a heartbeat-rate failure surfaces once an hour, never as a flood.
   */
  private transcriptCheckFailure(layout: string, err: unknown): Parameters<DegradationReporter['report']>[0] {
    return {
      feature: 'TopicResumeMap.claudeTranscriptExists',
      primary: `Confirm a Claude session transcript exists by checking ${layout}`,
      fallback: 'The check is treated as a miss (transcript not found)',
      reason: `Transcript lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      impact: 'A live Claude session can read as missing — its resume entry may be expired, and the next spawn would start a fresh conversation instead of resuming',
    };
  }
}
