/**
 * Tells the owner once that this agent used to send fault reports without asking, and that this has stopped.
 * It asks nothing and decides nothing: whether a report may leave is FeedbackManager.canForward's alone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';

export const REPORTS_STOPPED_TEXT = 'Until now I sent fault reports without asking you. That has stopped.';

/** "Told" is its own mark and no answer: a later question about reports is not taken as already asked. */
export function reportsStoppedMark(stateDir: string): string {
  return path.join(stateDir, 'state', 'reports-stopped-told.json');
}

export interface ReportsStoppedDeps {
  stateDir: string;
  /** This machine's own list shows a report that was sent, and its sender now holds reports back. */
  sentAndStopped: () => boolean;
  /** No other running machine of the agent has a version from before the stop. */
  stoppedEverywhere: () => boolean;
  /** `not-sent` only when it certainly did not go out. Throwing means: not known. Null: there is no owner conversation. */
  send: (() => Promise<'sent' | 'not-sent'>) | null;
}

/** The list of reports is read, and a failed try repeated, at most once in this time. */
const AGAIN_AFTER_MS = 60 * 60_000;

/** Call it when an ordinary answer has just reached a person. Never throws. */
export function reportsStoppedNotice(deps: () => ReportsStoppedDeps, now: () => number = Date.now): () => Promise<void> {
  let busy = false;
  let triedAt: number | null = null;
  return async () => {
    if (busy || (triedAt !== null && now() - triedAt < AGAIN_AFTER_MS)) return;
    busy = true;
    try {
      const d = deps();
      const mark = reportsStoppedMark(d.stateDir);
      if (fs.existsSync(mark) || !d.send || !d.stoppedEverywhere()) return;
      triedAt = now(); // before the list is read, so it is not read again at every answer
      if (!d.sentAndStopped()) return;
      // Marked before the send, and taken back only when it certainly did not go out: rather never than twice.
      fs.mkdirSync(path.dirname(mark), { recursive: true });
      fs.writeFileSync(mark, `${JSON.stringify({ version: 1, toldAt: new Date(now()).toISOString() })}\n`, { flag: 'wx', mode: 0o600 });
      if (await d.send() === 'not-sent') SafeFsExecutor.safeUnlinkSync(mark, { operation: 'src/core/reportsStoppedNotice.ts' });
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'FeedbackManager.reportsStopped',
        primary: 'Tell the owner once that reports are no longer sent',
        fallback: 'Without a mark nothing was said, and a later answer tries again. With a mark it is not repeated.',
        reason: err instanceof Error ? err.message : String(err),
        impact: 'The owner may not have been told. Reports stay on this machine either way.',
      });
    } finally {
      busy = false;
    }
  };
}
