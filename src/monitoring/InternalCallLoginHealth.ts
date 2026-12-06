/**
 * InternalCallLoginHealth — says so, once, when the login the server's own model calls use stops working.
 *
 * The server's internal checks (PromptGate, UnjustifiedStopGate, TopicIntentExtractor, SessionWatchdog,
 * reviewers) run `claude -p` children with the server's own environment. On a machine whose default
 * login has expired, every one of those calls fails and every check falls back quietly: PromptGate to
 * patterns only, the stop gate to letting the stop through. On 2026-11-29 the M5 ran like that for at
 * least a day, and the only trace was a metrics label that read "max-turns" (CMT-110).
 *
 * ClaudeKeyHealth already watches a CONFIGURED sign-in key. This watches the other case: no key, a
 * stored login. It listens to `reportClaudeCallOutcome` and opens one report per login home (the
 * config home a call used, or the default login) the first time a call reads expired, signed out,
 * rejected or not logged in. Further failures on that login only count. A good call on it closes the
 * episode, so a later failure reports again, but never within an hour of the last report for that
 * login (an unreliable login must not report on every flip). An episode still open after a day
 * reports once more.
 *
 * Signal, not authority: it blocks nothing, retries nothing and changes no login. The report goes
 * through DegradationReporter, which already routes to the operator's attention and the health check.
 * The report names the login home (a path) and never carries CLI text, a credential or a prompt.
 */

import os from 'node:os';
import path from 'node:path';
import type { ClaudeCallContext, ClaudeCallOutcome } from '../core/claudeChildAuth.js';

export const REALERT_AFTER_MS = 24 * 60 * 60_000;
/** A login that flips between working and failing reports at most once in this window. */
export const MIN_REPORT_GAP_MS = 60 * 60_000;
/** Bounded: one entry per login home, and a machine has a handful. */
const MAX_TRACKED_HOMES = 64;

const FAILURE_OUTCOMES: ReadonlySet<ClaudeCallOutcome> = new Set(['expired', 'signed-out', 'rejected', 'no-auth']);

export interface InternalCallLoginReport {
  feature: string;
  primary: string;
  fallback: string;
  reason: string;
  impact: string;
}

export interface InternalCallLoginHealthDeps {
  /** DegradationReporter.report in production. */
  report: (event: InternalCallLoginReport) => void;
  /** True when a configured sign-in key is in use: ClaudeKeyHealth owns that case. */
  hasConfiguredKey: () => boolean;
  /** A short name for this machine, for the report text. */
  machineName: string;
  now?: () => number;
  log?: (message: string) => void;
}

interface Episode {
  outcome: ClaudeCallOutcome;
  openedAt: number;
  reportedAt: number;
  failures: number;
  /** The narrower impact the last reporter declared, when its calls are the only ones on this login. */
  impact?: ClaudeCallContext['impact'];
}

export interface InternalCallLoginState {
  configHome: string;
  outcome: ClaudeCallOutcome;
  openedAt: string;
  failures: number;
}

const DEFAULT_HOME_LABEL = 'the default login (~/.claude)';

function describe(outcome: ClaudeCallOutcome): string {
  switch (outcome) {
    case 'expired': return 'has expired and cannot be renewed';
    case 'signed-out': return 'reads signed out';
    case 'rejected': return 'was rejected by Anthropic (401)';
    default: return 'is not signed in';
  }
}

export class InternalCallLoginHealth {
  private readonly episodes = new Map<string, Episode>();
  /** Last report per login home, kept after an episode closes (bounded with the episodes). */
  private readonly lastReportAt = new Map<string, number>();
  private readonly now: () => number;
  private readonly defaultHomePath: string;

  constructor(private readonly deps: InternalCallLoginHealthDeps & { defaultHomePath?: string }) {
    this.now = deps.now ?? Date.now;
    this.defaultHomePath = path.resolve(deps.defaultHomePath ?? path.join(os.homedir(), '.claude'));
  }

  /** A config home that IS the default login counts as the default, so one login is one episode. */
  private homeKey(configHome: string | null | undefined): string {
    if (!configHome) return DEFAULT_HOME_LABEL;
    return path.resolve(configHome) === this.defaultHomePath ? DEFAULT_HOME_LABEL : configHome;
  }

  /** The listener for `addClaudeCallOutcomeListener`. Never throws. */
  noteOutcome(outcome: ClaudeCallOutcome, context: ClaudeCallContext | null): void {
    try {
      if (this.deps.hasConfiguredKey()) return;
      const home = this.homeKey(context?.configHome);
      const episode = this.episodes.get(home);
      if (outcome === 'ok') {
        if (!episode) return;
        this.episodes.delete(home);
        this.deps.log?.(`[InternalCallLoginHealth] ${home} works again after ${episode.failures} failed call(s)`);
        return;
      }
      if (!FAILURE_OUTCOMES.has(outcome)) return;
      const now = this.now();
      if (episode) {
        episode.failures++;
        episode.outcome = outcome;
        if (context?.impact) episode.impact = context.impact;
        if (now - episode.reportedAt < REALERT_AFTER_MS) return;
        episode.reportedAt = now;
        this.send(home, outcome, true, episode.impact);
        return;
      }
      if (this.episodes.size >= MAX_TRACKED_HOMES) {
        const oldest = this.episodes.keys().next().value;
        if (oldest !== undefined) this.episodes.delete(oldest);
      }
      const last = this.lastReportAt.get(home);
      const recentlyReported = last !== undefined && now - last < MIN_REPORT_GAP_MS;
      this.episodes.set(home, { outcome, openedAt: now, reportedAt: recentlyReported ? last : now, failures: 1, impact: context?.impact });
      if (recentlyReported) return;
      this.send(home, outcome, false, context?.impact);
    } catch {
      // @silent-fallback-ok: a monitor fault must never break the model call that reported to it.
    }
  }

  /** Open episodes, for health and tests. */
  state(): InternalCallLoginState[] {
    return [...this.episodes.entries()].map(([configHome, e]) => ({
      configHome, outcome: e.outcome, openedAt: new Date(e.openedAt).toISOString(), failures: e.failures,
    }));
  }

  private send(home: string, outcome: ClaudeCallOutcome, stillOpen: boolean, impact?: ClaudeCallContext['impact']): void {
    this.lastReportAt.delete(home);
    this.lastReportAt.set(home, this.now());
    if (this.lastReportAt.size > MAX_TRACKED_HOMES) {
      const oldest = this.lastReportAt.keys().next().value;
      if (oldest !== undefined) this.lastReportAt.delete(oldest);
    }
    const who = home === DEFAULT_HOME_LABEL ? home : `the login at ${home}`;
    // A scoped report (the fold's one pool account) says what actually stops; the default wording
    // is for a login every internal call shares.
    this.deps.report(impact ? {
      feature: 'InternalCallLogin',
      primary: `${impact.scope} runs on a working Claude login`,
      fallback: impact.fallback,
      reason: `On ${this.deps.machineName}, ${who} ${describe(outcome)}${stillOpen ? ' (still, a day later)' : ''}.`,
      impact: impact.advice,
    } : {
      feature: 'InternalCallLogin',
      primary: "The server's own checks run on a working Claude login",
      fallback: 'Each check falls back: the prompt check uses patterns only and the stop check lets every stop through',
      reason: `On ${this.deps.machineName}, ${who} ${describe(outcome)}${stillOpen ? ' (still, a day later)' : ''}. Every internal check call on it fails until it is signed in again.`,
      impact: "The server's safety checks are not running on this machine. Sign this login in again, or start the server on a working pool login.",
    });
  }
}
