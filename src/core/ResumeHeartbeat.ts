/**
 * ResumeHeartbeat — the 60-second topic→transcript-id refresh tick.
 *
 * Extracted from `commands/server.ts` so the tick that production runs is the
 * tick the tests run. It gathers every topic-linked live session (Telegram
 * topics, Slack channels under their synthetic ids), pairs each with the
 * Claude session id its hooks reported AND the framework it was spawned on,
 * and hands the set to `TopicResumeMap.refreshResumeMappingsAsync`.
 *
 * The framework is load-bearing (2026-10-13 server-loop freeze): without it
 * the map checked a Claude session's id in every transcript layout, and a
 * stale Claude id walked the entire Codex rollout archive on the main thread
 * once a minute. With it, a session known to be claude-code checks Claude
 * transcripts only. A missing transcript is an honest miss: the existing
 * mapping is kept and nothing is substituted.
 */

import { setTimeout as sleep } from 'node:timers/promises';
import type { TopicResumeMap } from './TopicResumeMap.js';

export interface ResumeHeartbeatSession {
  tmuxSession: string;
  claudeSessionId?: string | null;
  framework?: string;
}

export interface ResumeHeartbeatEntry {
  sessionName: string;
  claudeSessionId?: string;
  framework?: string;
}

export interface ResumeHeartbeatDeps {
  topicResumeMap: Pick<TopicResumeMap, 'refreshResumeMappingsAsync' | 'jsonlExistsAsync'>;
  listRunningSessions: () => ResumeHeartbeatSession[];
  /** Telegram topic id → tmux session name (absent when Telegram is not configured). */
  telegramTopicSessions?: () => Iterable<[number, string]>;
  /** Slack channel registry + the channel resume writer (absent when Slack is not configured). */
  slack?: {
    getChannelRegistry: () => Record<string, { sessionName: string }>;
    saveChannelResume: (channelId: string, uuid: string, sessionName: string) => void;
    channelToSyntheticId: (channelId: string) => number;
  };
  /** Per-lookup deadline. Production omits it (400 ms); a test on a loaded
   *  machine may lengthen it. The 2 s pass deadline still bounds every pass. */
  probeDeadlineMs?: number;
}

/** Build the heartbeat input: every topic-linked session with its id + framework. */
export function buildResumeHeartbeatInput(deps: ResumeHeartbeatDeps): Map<number, ResumeHeartbeatEntry> {
  const enriched = new Map<number, ResumeHeartbeatEntry>();
  const sessions = new Map<string, ResumeHeartbeatSession>();
  for (const s of deps.listRunningSessions()) if (!sessions.has(s.tmuxSession)) sessions.set(s.tmuxSession, s);

  if (deps.telegramTopicSessions) {
    for (const [topicId, sessionName] of deps.telegramTopicSessions()) {
      const session = sessions.get(sessionName);
      enriched.set(topicId, {
        sessionName,
        claudeSessionId: session?.claudeSessionId ?? undefined,
        framework: session?.framework,
      });
    }
  }

  if (deps.slack) {
    const registry = deps.slack.getChannelRegistry();
    for (const [channelId, entry] of Object.entries(registry)) {
      const session = sessions.get(entry.sessionName);
      enriched.set(deps.slack.channelToSyntheticId(channelId), {
        sessionName: entry.sessionName,
        claudeSessionId: session?.claudeSessionId ?? undefined,
        framework: session?.framework,
      });
    }
  }
  return enriched;
}

const PASS_DEADLINE_MS = 2_000;
const PROBE_DEADLINE_MS = 400;
const MAX_OUTSTANDING_PROBES = 2;
const BINDING_BATCH_SIZE = 16;

interface HeartbeatState {
  running: boolean;
  nextStart: number;
  nextSlack: number;
  slackFirst: boolean;
  outstanding: Set<string>;
}

const states = new WeakMap<ResumeHeartbeatDeps['topicResumeMap'], HeartbeatState>();

/** A native filesystem request can outlive a deadline. Keep its slot until it really settles. */
function boundedProbe(
  state: HeartbeatState, resumeMap: ResumeHeartbeatDeps['topicResumeMap'],
  uuid: string, framework: string | undefined, passSignal: AbortSignal,
  probeDeadlineMs: number = PROBE_DEADLINE_MS,
): Promise<boolean> {
  const key = `${framework ?? ''}\0${uuid}`;
  if (passSignal.aborted || state.outstanding.has(key) || state.outstanding.size >= MAX_OUTSTANDING_PROBES) {
    return Promise.resolve(false);
  }
  state.outstanding.add(key);
  const deadline = new AbortController();
  const signal = AbortSignal.any([passSignal, deadline.signal]);
  const request = Promise.resolve().then(() => resumeMap.jsonlExistsAsync(uuid, framework, signal));
  const result = request.then(
    found => !signal.aborted && found,
    () => false, // @silent-fallback-ok: an unconfirmed transcript cannot refresh a mapping
  ).finally(() => state.outstanding.delete(key));

  // Cancel the timer when the lookup returns early. Abort the search on a timeout
  // so it does not submit more native calls once the outstanding call releases.
  const timer = new AbortController();
  const limit = sleep(probeDeadlineMs, false, { signal: AbortSignal.any([passSignal, timer.signal]) })
    .then(() => { deadline.abort(); return false; }, () => false);
  return Promise.race([result, limit]).finally(() => timer.abort());
}

/**
 * One 60-second heartbeat pass. Only completed observations can refresh
 * mappings. Keep two native-lookup slots so one blocked path leaves room for
 * other transcripts, and start each pass at the next topic for fairness.
 */
export async function runResumeHeartbeatTick(deps: ResumeHeartbeatDeps): Promise<void> {
  let state = states.get(deps.topicResumeMap);
  if (!state) {
    state = { running: false, nextStart: 0, nextSlack: 0, slackFirst: false, outstanding: new Set() };
    states.set(deps.topicResumeMap, state);
  }
  if (state.running) return;
  state.running = true;
  const signal = AbortSignal.timeout(PASS_DEADLINE_MS);
  try {
    const currentBindings = () => buildResumeHeartbeatInput(deps);
    const snapshot = currentBindings();
    const entries = [...snapshot].filter(([, binding]) => binding.claudeSessionId);
    const start = state.nextStart % Math.max(1, entries.length);
    const rotated = new Map([...entries.slice(start), ...entries.slice(0, start)].slice(0, BINDING_BATCH_SIZE));
    const checks = new Map<string, Promise<boolean>>();
    const active = state;
    const exists = (uuid: string, framework?: string): Promise<boolean> => {
      const key = `${framework ?? ''}\0${uuid}`;
      let check = checks.get(key);
      if (!check) {
        check = boundedProbe(active, deps.topicResumeMap, uuid, framework, signal, deps.probeDeadlineMs);
        checks.set(key, check);
      }
      return check;
    };
    const slack = deps.slack;
    const refreshSlack = async (): Promise<void> => {
      if (!slack || signal.aborted) return;
      const channels = Object.entries(slack.getChannelRegistry())
        .filter(([channelId]) => snapshot.get(slack.channelToSyntheticId(channelId))?.claudeSessionId);
      const start = active.nextSlack % Math.max(1, channels.length);
      let considered = 0;
      for (const [channelId, channel] of [...channels.slice(start), ...channels.slice(0, start)].slice(0, BINDING_BATCH_SIZE)) {
        if (signal.aborted) break;
        considered++;
        const topicId = slack.channelToSyntheticId(channelId);
        const info = snapshot.get(topicId);
        if (!info?.claudeSessionId || info.sessionName !== channel.sessionName
          || !await exists(info.claudeSessionId, info.framework)) continue;
        const now = currentBindings().get(topicId);
        if (!signal.aborted && now?.sessionName === info.sessionName
          && now.claudeSessionId === info.claudeSessionId && now.framework === info.framework) {
          slack.saveChannelResume(channelId, info.claudeSessionId, info.sessionName);
        }
      }
      active.nextSlack = start + Math.max(1, considered);
    };
    const slackFirst = state.slackFirst;
    state.slackFirst = !state.slackFirst;
    if (slackFirst) await refreshSlack();
    if (!signal.aborted) {
      const considered = await deps.topicResumeMap.refreshResumeMappingsAsync(rotated, currentBindings, signal, exists);
      state.nextStart = start + Math.max(1, considered);
    }
    if (!slackFirst) await refreshSlack();
  } catch (err) {
    // @silent-fallback-ok: deadline or cancellation stops this pass; any unconfirmed transcript leaves its existing resume mapping unchanged
    if (!signal.aborted) throw err;
  } finally {
    state.running = false;
  }
}
