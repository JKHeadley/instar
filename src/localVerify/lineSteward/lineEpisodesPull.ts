/**
 * The signed pool read `line-episodes-pull` (spec docs/specs/test-machine-version-self-heal.md
 * A3): a lead taking over reads the previous lead's skew rows and out-of-line episodes once,
 * and `GET /local-verify/skew?scope=pool` / `/out-of-line?scope=pool` read every machine's
 * through the same verb. Read/observe class; the request envelope is signed (MeshRpc), and
 * there is NO bearer fallback: a lead that predates this verb reads as unrecoverable, which is
 * safe (the new lead starts with a repair budget of one and says so).
 */

import type { LineEpisodesFile, SkewFile } from './lineState.js';

export const LINE_EPISODES_PULL_MAX_BYTES = 512 * 1024;
export const LINE_EPISODES_PULL_TIMEOUT_MS = 8_000;

export type LineEpisodesPullCommand = { type?: unknown; pick?: unknown };

export type LineEpisodesPullResponse =
  | { ok: true; machineId: string; leadMachineId: string; holdsLease: boolean; skew: SkewFile | null; episodes: LineEpisodesFile | null; truncated?: true }
  | { ok: false; reason: 'line-steward-off' | 'oversize' | 'malformed' };

export function createLineEpisodesPullHandler(deps: {
  selfMachineId: string;
  view: () => { skew: SkewFile; episodes: LineEpisodesFile; leadMachineId: string; holdsLease: boolean } | null;
}): (cmd: LineEpisodesPullCommand) => Promise<LineEpisodesPullResponse> {
  return async (cmd) => {
    const pick = cmd.pick === undefined || cmd.pick === 'both' || cmd.pick === 'skew' || cmd.pick === 'episodes' ? (cmd.pick ?? 'both') : null;
    if (pick === null) return { ok: false, reason: 'malformed' };
    const v = deps.view();
    if (!v) return { ok: false, reason: 'line-steward-off' };
    const answer: LineEpisodesPullResponse = {
      ok: true, machineId: deps.selfMachineId, leadMachineId: v.leadMachineId, holdsLease: v.holdsLease,
      skew: pick === 'episodes' ? null : v.skew,
      episodes: pick === 'skew' ? null : v.episodes,
    };
    if (Buffer.byteLength(JSON.stringify(answer), 'utf8') > LINE_EPISODES_PULL_MAX_BYTES) {
      // The rings are bounded; an answer this large means a foreign or corrupt file. Answer the
      // open rows only and say so rather than fail the read.
      const skew = answer.skew ? { ...answer.skew, closed: {} } : null;
      const episodes = answer.episodes ? { ...answer.episodes, machines: Object.fromEntries(Object.entries(answer.episodes.machines).map(([k, m]) => [k, { ...m, closed: [] }])) } : null;
      const small: LineEpisodesPullResponse = { ...answer, skew, episodes, truncated: true };
      if (Buffer.byteLength(JSON.stringify(small), 'utf8') > LINE_EPISODES_PULL_MAX_BYTES) return { ok: false, reason: 'oversize' };
      return small;
    }
    return answer;
  };
}

/** Shape-check a peer's answer before adopting it. */
export function parseLineEpisodesPullAnswer(raw: unknown): { skew: SkewFile; episodes: LineEpisodesFile } | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<LineEpisodesPullResponse> & { skew?: unknown; episodes?: unknown };
  if (r.ok !== true) return null;
  const skew = r.skew as SkewFile | null | undefined;
  const episodes = r.episodes as LineEpisodesFile | null | undefined;
  if (!skew || skew.version !== 1 || typeof skew.open !== 'object' || typeof skew.closed !== 'object') return null;
  if (!episodes || episodes.version !== 1 || typeof episodes.machines !== 'object') return null;
  return { skew, episodes };
}
