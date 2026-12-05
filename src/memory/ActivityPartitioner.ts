/**
 * ActivityPartitioner — Dual-source activity timeline builder with boundary detection.
 *
 * Reads from two sources to build a unified activity timeline:
 *   1. Session logs (tmux capture-pane) — WHAT the agent did
 *   2. Telegram topic logs (JSONL) — WHY the agent did it
 *
 * Identifies natural boundaries where activity shifts, producing
 * discrete ActivityUnits that the Sentinel can digest independently.
 *
 * Boundary detection signals (ranked by strength):
 *   1. Explicit topic shift in Telegram ("now let's work on X")
 *   2. Git commit in session output (task completion marker)
 *   3. Long pause (30+ min gap in activity)
 *   4. Telegram topic change (messages shift subject)
 *   5. Time threshold (60 min max per unit)
 *
 * Implements Phase 3 of PROP-memory-architecture.md v3.1.
 */

import type { BoundarySignal } from './EpisodicMemory.js';
import { mergeDefaults } from '../core/mergeDefaults.js';

// ─── Types ──────────────────────────────────────────────────────────

export interface TelegramLogEntry {
  messageId: number;
  topicId: number | null;
  text: string;
  fromUser: boolean;
  timestamp: string;
  sessionName: string | null;
  senderName?: string;
}

export interface ActivityUnit {
  startedAt: string;
  endedAt: string;
  sessionContent: string;
  telegramContent?: string;
  boundarySignal: BoundarySignal;
}

export interface PartitionInput {
  sessionOutput: string;
  telegramMessages?: TelegramLogEntry[];
  lastDigestedAt?: string;
  /**
   * Message cursor: only messages stamped after this are new. Defaults to
   * lastDigestedAt. Kept separate because lastDigestedAt is the end of the
   * last window (the capture time), and a message stamped before a capture
   * can be logged after it.
   */
  messagesAfter?: string;
  /**
   * Where the window opens when nothing has been digested yet (normally the
   * session's own start). Telegram messages older than this belong to an
   * earlier session on the same topic, which already digested them; and the
   * pane snapshot needs a real start so its window is never zero-length.
   */
  windowStart?: string;
  /** Capture time of the pane snapshot (defaults to the current time). */
  now?: string;
}

export interface ActivityPartitionerConfig {
  /** Minimum messages before creating a digest (default: 5) */
  minTelegramMessages: number;
  /** Minimum session output minutes before creating a digest (default: 10) */
  minSessionMinutes: number;
  /** Maximum time per activity unit in minutes (default: 60) */
  maxUnitMinutes: number;
  /** Pause threshold in minutes that triggers a boundary (default: 30) */
  pauseThresholdMinutes: number;
}

const DEFAULT_CONFIG: ActivityPartitionerConfig = {
  minTelegramMessages: 5,
  minSessionMinutes: 10,
  maxUnitMinutes: 60,
  pauseThresholdMinutes: 30,
};

// ─── Boundary Detection Patterns ────────────────────────────────────

const EXPLICIT_SWITCH_PATTERNS = [
  /now let'?s (work on|move to|switch to|look at|focus on)/i,
  /moving on to/i,
  /let'?s (change|switch) (to|gears)/i,
  /next (task|topic|thing)/i,
  /ok\s+(now|next)/i,
];

const GIT_COMMIT_PATTERN = /\[(?:main|master|[a-z0-9/-]+)\s+[a-f0-9]{7,}\]/;
const COMMIT_MESSAGE_PATTERN = /^commit [a-f0-9]{40}$/m;
const GIT_PUSH_PATTERN = /(?:->|\.\.)\s+(?:main|master|origin)/;

// ─── ActivityPartitioner ────────────────────────────────────────────

export class ActivityPartitioner {
  private readonly config: ActivityPartitionerConfig;

  constructor(config?: Partial<ActivityPartitionerConfig>) {
    this.config = mergeDefaults(DEFAULT_CONFIG, config);
  }

  /**
   * Build a unified activity timeline from session + Telegram logs.
   * Identifies natural boundaries where activity shifts.
   */
  partition(input: PartitionInput): ActivityUnit[] {
    const { sessionOutput, telegramMessages, lastDigestedAt, windowStart } = input;
    const now = input.now ?? new Date().toISOString();

    // The timeline holds only TIMESTAMPED events (Telegram messages). The
    // pane snapshot has no timestamps: it is what the screen shows at capture
    // time, so it is attached to the newest window below instead of being a
    // timeline event. (As a timeline event stamped at lastDigestedAt/now it
    // used to land alone in a start == end window after a time-threshold
    // flush: 189 zero-length digests in one day on the Studio, CMT-2677.)
    const events = this.buildTimeline(telegramMessages, input.messagesAfter ?? lastDigestedAt, windowStart);
    const units = events.length > 0 ? this.splitAtBoundaries(events) : [];

    if (sessionOutput.split('\n').some(l => l.trim())) {
      this.attachSnapshot(units, sessionOutput, lastDigestedAt ?? windowStart ?? now, now);
    }

    // Filter out units that are too small
    return units.filter(unit => this.meetsMinimumThreshold(unit, telegramMessages));
  }

  /**
   * Put the pane snapshot into the newest window and stretch that window to
   * the capture time: a quiet chat does not mean a quiet session, and the
   * last messages are the context for what the pane shows. With no window
   * yet, the snapshot gets its own, opening at openFrom.
   */
  private attachSnapshot(units: ActivityUnit[], sessionOutput: string, openFrom: string, now: string): void {
    const signal: BoundarySignal = this.isGitCommit(sessionOutput) ? 'task_complete' : 'session_end';
    const last = units[units.length - 1];
    if (last) {
      last.sessionContent = last.sessionContent ? `${last.sessionContent}\n${sessionOutput}` : sessionOutput;
      if (now > last.endedAt) last.endedAt = now;
      if (signal === 'task_complete') last.boundarySignal = signal;
      return;
    }
    units.push({ startedAt: openFrom < now ? openFrom : now, endedAt: now, sessionContent: sessionOutput, boundarySignal: signal });
  }

  // ─── Timeline Building ──────────────────────────────────────────

  private buildTimeline(
    telegramMessages: TelegramLogEntry[] | undefined,
    lastDigestedAt: string | undefined,
    windowStart: string | undefined,
  ): TimelineEvent[] {
    const events: TimelineEvent[] = [];
    if (telegramMessages) {
      // After a digest: strictly newer messages. Before the first digest:
      // messages from the session's own start onward (inclusive).
      const filtered = lastDigestedAt
        ? telegramMessages.filter(m => m.timestamp > lastDigestedAt)
        : windowStart
          ? telegramMessages.filter(m => m.timestamp >= windowStart)
          : telegramMessages;
      for (const msg of filtered) {
        events.push({
          timestamp: msg.timestamp,
          type: 'telegram',
          content: `[${msg.fromUser ? 'User' : 'Agent'}] ${msg.text}`,
          telegramEntry: msg,
        });
      }
    }
    events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    return events;
  }

  // ─── Boundary Detection ─────────────────────────────────────────

  private splitAtBoundaries(events: TimelineEvent[]): ActivityUnit[] {
    if (events.length === 0) return [];

    const units: ActivityUnit[] = [];
    let currentStart = events[0].timestamp;
    let currentSessionContent: string[] = [];
    let currentTelegramContent: string[] = [];
    let lastEventTime = events[0].timestamp;

    const flushUnit = (endTime: string, signal: BoundarySignal) => {
      if (currentSessionContent.length === 0 && currentTelegramContent.length === 0) return;

      units.push({
        startedAt: currentStart,
        endedAt: endTime,
        sessionContent: currentSessionContent.join('\n'),
        telegramContent: currentTelegramContent.length > 0
          ? currentTelegramContent.join('\n')
          : undefined,
        boundarySignal: signal,
      });

      currentStart = endTime;
      currentSessionContent = [];
      currentTelegramContent = [];
    };

    for (const event of events) {
      // Check for time threshold boundary
      const minutesSinceStart = this.minutesBetween(currentStart, event.timestamp);
      if (minutesSinceStart >= this.config.maxUnitMinutes) {
        flushUnit(event.timestamp, 'time_threshold');
      }

      // Check for long pause boundary
      const minutesSinceLast = this.minutesBetween(lastEventTime, event.timestamp);
      if (minutesSinceLast >= this.config.pauseThresholdMinutes) {
        flushUnit(event.timestamp, 'long_pause');
      }

      // Check for explicit topic switch (Telegram messages only)
      if (event.type === 'telegram' && event.telegramEntry?.fromUser) {
        if (this.isExplicitSwitch(event.content)) {
          flushUnit(event.timestamp, 'explicit_switch');
        }
      }

      // Check for git commit (session output only)
      if (event.type === 'session') {
        if (this.isGitCommit(event.content)) {
          // Add this content first, then flush — the commit belongs to the current unit
          currentSessionContent.push(event.content);
          flushUnit(event.timestamp, 'task_complete');
          lastEventTime = event.timestamp;
          continue;
        }
      }

      // Add to current unit
      if (event.type === 'session') {
        currentSessionContent.push(event.content);
      } else {
        currentTelegramContent.push(event.content);
      }

      lastEventTime = event.timestamp;
    }

    // Flush remaining content
    if (currentSessionContent.length > 0 || currentTelegramContent.length > 0) {
      flushUnit(lastEventTime, 'session_end');
    }

    return units;
  }

  // ─── Pattern Matching ───────────────────────────────────────────

  private isExplicitSwitch(text: string): boolean {
    return EXPLICIT_SWITCH_PATTERNS.some(p => p.test(text));
  }

  private isGitCommit(text: string): boolean {
    return GIT_COMMIT_PATTERN.test(text) ||
           COMMIT_MESSAGE_PATTERN.test(text) ||
           GIT_PUSH_PATTERN.test(text);
  }

  // ─── Threshold Checks ──────────────────────────────────────────

  private meetsMinimumThreshold(unit: ActivityUnit, telegramMessages?: TelegramLogEntry[]): boolean {
    // Check Telegram message count
    if (unit.telegramContent) {
      const messageCount = unit.telegramContent.split('\n').filter(l => l.trim()).length;
      if (messageCount >= this.config.minTelegramMessages) return true;
    }

    // Check session duration
    const durationMinutes = this.minutesBetween(unit.startedAt, unit.endedAt);
    if (durationMinutes >= this.config.minSessionMinutes) return true;

    // Check session content volume (fallback for non-timestamped output)
    if (unit.sessionContent.length > 500) return true;

    return false;
  }

  // ─── Utilities ──────────────────────────────────────────────────

  private minutesBetween(start: string, end: string): number {
    const startMs = new Date(start).getTime();
    const endMs = new Date(end).getTime();
    return (endMs - startMs) / (1000 * 60);
  }
}

// ─── Internal Types ─────────────────────────────────────────────────

interface TimelineEvent {
  timestamp: string;
  type: 'session' | 'telegram';
  content: string;
  telegramEntry?: TelegramLogEntry;
}
