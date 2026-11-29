/**
 * Project Momentum: Codex turn-end capture wiring (CMT-2416, spec §6). Every 30 seconds, for each running Codex
 * Telegram topic session on this machine, find its current rollout (the inbound delivery store's newest rollout for
 * the conversation, written since the session started) and append each new `task_complete` to the same durable
 * turn-end queue the Claude Stop hook feeds. The tailer's cursor commits only after the queue append.
 */
import path from 'node:path';
import { CodexRolloutTailer } from '../core/MomentumCodexTurnEnds.js';
import type { MomentumTurnEndQueue } from '../core/MomentumTurnEndQueue.js';
import { CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';

export interface CodexCaptureDeps {
  stateDir: string;
  enabled: () => boolean;
  queue: MomentumTurnEndQueue;
  runningSessions: () => ReadonlyArray<{ id?: string; tmuxSession: string; telegramTopicId?: number; framework?: string; startedAt: string }>;
  /** The newest rollout path bound for this conversation since `sinceMs`, or null. */
  latestRolloutPath: (conversationId: string, sinceMs: number, tmuxSession?: string) => string | null;
}

export function startCodexCapture(d: CodexCaptureDeps): { poll: () => number; stop: () => void } {
  const tailer = new CodexRolloutTailer(path.join(d.stateDir, 'project-momentum', 'codex-cursors'));
  const poll = (): number => {
    if (!d.enabled()) return 0;
    let n = 0;
    for (const s of d.runningSessions()) {
      if (s.framework !== CODEX_CLI_FRAMEWORK || typeof s.telegramTopicId !== 'number' || s.telegramTopicId <= 0) continue;
      const since = Date.parse(s.startedAt);
      let rollout: string | null = null;
      try { rollout = d.latestRolloutPath(String(s.telegramTopicId), Number.isFinite(since) ? since : 0, s.tmuxSession); } catch { rollout = null; } // @silent-fallback-ok: no rollout yet, the stopgap covers this project
      if (!rollout) continue;
      const p = tailer.poll(rollout);
      let ok = true;
      for (const e of p.ends) {
        const id = d.queue.append({ conversationKey: `telegram:${s.telegramTopicId}`, tmuxSession: s.tmuxSession, framework: CODEX_CLI_FRAMEWORK, at: e.at, lastMessage: e.lastMessage, claudeSessionId: null });
        if (!id) { ok = false; break; }
        p.commitThrough(e.offset); // per line: a later failed append never re-reads an end already queued
        n++;
      }
      if (ok) p.commit(); // everything read is queued (or there were no ends): move past the rest
    }
    return n;
  };
  const t = setInterval(() => { try { poll(); } catch { /* @silent-fallback-ok: the next poll retries; turn ends wait in the rollout */ } }, 30_000);
  t.unref?.();
  return { poll, stop: () => clearInterval(t) };
}
