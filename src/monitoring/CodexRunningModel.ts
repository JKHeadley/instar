import fs from 'node:fs';
import type { Session } from '../core/types.js';
import { CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import type { DegradationReporter } from './DegradationReporter.js';

export const CODEX_MODEL_TAIL_BYTES = 256 * 1024;
const SAMPLE_INTERVAL_MS = 60_000;

/** Return the newest model evidence in a bounded snapshot of the rollout. */
export function readCodexRunningModel(rolloutPath: string): string | null {
  try {
    const fd = fs.openSync(rolloutPath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size === 0) return null;
      const length = Math.min(stat.size, CODEX_MODEL_TAIL_BYTES);
      const start = stat.size - length;
      const buffer = Buffer.alloc(length);
      if (fs.readSync(fd, buffer, 0, length, start) !== length) return null;
      const lines = buffer.toString('utf8').split('\n');
      // A seek into the file may have landed in the middle of a record.
      for (let i = lines.length - 1; i >= (start === 0 ? 0 : 1); i--) {
        if (!lines[i]) continue;
        try {
          const record = JSON.parse(lines[i]);
          const payload = record?.payload;
          const model = record?.type === 'turn_context' ? payload?.model
            : record?.type === 'event_msg' && payload?.type === 'thread_settings_applied'
              ? payload.thread_settings?.model : undefined;
          if (typeof model === 'string' && /^[a-z0-9][a-z0-9._:/-]{0,127}$/i.test(model)) return model;
        } catch { /* @silent-fallback-ok — skip malformed or partially written JSONL records */ }
      }
      return null;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null; // @silent-fallback-ok — an unreadable rollout is unknown
  }
}

interface Observation {
  rolloutId: Session['claudeSessionId'];
  path: string | null;
  sampledAt: number;
  model: string | null;
  reportedPairs: Set<string>;
}

export class CodexRunningModel {
  private readonly observations = new Map<string, Observation>();

  constructor(
    private readonly resolvePath: (session: Session) => string | null,
    private readonly report: DegradationReporter['report'],
  ) {}

  prune(running: Session[]): void {
    if (this.observations.size === 0) return;
    const live = new Set(running.map(session => session.id));
    for (const id of this.observations.keys()) {
      if (!live.has(id)) this.observations.delete(id);
    }
  }

  get(session: Session): string | null {
    if (session.framework !== CODEX_CLI_FRAMEWORK || session.status !== 'running') return null;
    const observed = this.observations.get(session.id);
    return observed && observed.rolloutId === session.claudeSessionId ? observed.model : null;
  }

  /** Sample the least recently checked bound session, at most one per tick. */
  sampleNext(running: Session[], profileModel: (session: Session) => string | undefined, now = Date.now()): void {
    let next: Session | undefined;
    let oldestSample = Infinity;
    for (const session of running) {
      if (session.framework !== CODEX_CLI_FRAMEWORK || session.status !== 'running' || !session.claudeSessionId) continue;
      const previous = this.observations.get(session.id);
      const sampledAt = previous && previous.rolloutId === session.claudeSessionId ? previous.sampledAt : -Infinity;
      if (now - sampledAt >= SAMPLE_INTERVAL_MS && sampledAt < oldestSample) {
        next = session;
        oldestSample = sampledAt;
      }
    }
    if (next) this.sample(next, profileModel, now);
  }

  private sample(session: Session, profileModel: (session: Session) => string | undefined, now: number): void {
    const previous = this.observations.get(session.id);
    const sameRollout = previous != null && previous.rolloutId === session.claudeSessionId;
    const path = (sameRollout ? previous.path : null) ?? this.resolvePath(session);
    const actual = path ? readCodexRunningModel(path) : null;
    const reportedPairs = previous?.reportedPairs ?? new Set<string>();
    this.observations.set(session.id, {
      rolloutId: session.claudeSessionId, path: actual ? path : null, sampledAt: now, model: actual, reportedPairs,
    });
    if (!actual) return;

    const expectedProfile = profileModel(session);
    const mismatches = new Set([session.model, expectedProfile].filter(
      (expected): expected is string => !!expected && expected !== actual,
    ));
    const newPairs = [...mismatches].map(expected => JSON.stringify([actual, expected]))
      .filter(pair => !reportedPairs.has(pair));
    if (newPairs.length === 0) return;
    // Name the cause that fits: a running model that differs from the launch model was switched inside
    // the session (Codex near an account's usage limit); one that still equals the launch model only
    // differs from a profile changed after launch.
    const switchedInSession = !!session.model && session.model !== actual;
    const reason = [
      `The session is running ${actual}.`,
      switchedInSession ? `It was started on ${session.model}.` : '',
      expectedProfile && expectedProfile !== session.model ? `Its current topic profile selects ${expectedProfile}.` : '',
      switchedInSession
        ? 'The usual cause is Codex switching models near an account’s usage limit.'
        : 'The topic profile changed after the session started.',
    ].filter(Boolean).join(' ');
    this.report({
      feature: 'CodexRunningModel',
      primary: 'Run the session on its expected Codex model.',
      fallback: `the ${actual} model`,
      reason,
      impact: `${reason} Restart the session using its topic profile to return to the configured model.`,
    });
    for (const pair of newPairs) reportedPairs.add(pair);
  }
}
