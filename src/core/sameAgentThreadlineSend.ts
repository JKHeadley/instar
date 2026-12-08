/**
 * A Threadline send addressed to one of this agent's OWN live sessions (Chief of Staff 546e7628 / 870aa878, Bug A).
 *
 * Threadline only reaches other agents: `threadline_send`'s `agentId` resolves by nickname, the known-agents list,
 * a fingerprint or the relay. It has no route to a session of the same agent. Such a send used to be gated as an
 * outside operation and raised an approval request that could never help (and, while app approvals were in setup,
 * filled the shared cap of waiting requests for every other session). The gate now refuses it at once, before any
 * approval is asked and with nothing stored, and names the route that does work: POST /messages/send.
 *
 * "One of this agent's own sessions" is decided against the server's LIVE session list (the tmux session name, or
 * `<agentName>/<tmux or display name>`), never by a name prefix or a bare display name, so a peer agent that happens to be
 * called "echo-something" is still gated exactly as before. A session on another machine of this agent is not in
 * the local list, so it too keeps today's gate (conservative: never refused on a guess).
 */
import { STANDING_SEND_TOOL_NAMES } from '../threadline/StandingPeerSend.js';

export interface LiveSessionName {
  name: string;
  tmuxSession: string;
}

/** The live session a Threadline send names, or null when it does not name one of this agent's own live sessions. */
export function sameAgentThreadlineTarget(
  toolName: unknown,
  toolInput: unknown,
  opts: { agentName: string; liveSessions: readonly LiveSessionName[] },
): LiveSessionName | null {
  if (typeof toolName !== 'string' || !STANDING_SEND_TOOL_NAMES.has(toolName)) return null;
  if (!toolInput || typeof toolInput !== 'object' || Array.isArray(toolInput)) return null;
  const raw = (toolInput as Record<string, unknown>).agentId;
  if (typeof raw !== 'string') return null;
  let target = raw.trim();
  if (!target) return null;
  // `<agentName>/<session>` names a session of this agent only when the prefix is exactly this agent's name.
  // Only that qualified form may match a session's free-text display name: a bare word such as "luna" can be a
  // peer agent's Threadline nickname, and a send to another agent must keep today's gate. A bare target matches
  // only the tmux session name, which carries this agent's own prefix.
  const slash = target.indexOf('/');
  if (slash >= 0) {
    if (target.slice(0, slash) !== opts.agentName) return null;
    target = target.slice(slash + 1);
    if (!target) return null;
    return opts.liveSessions.find((s) => s.tmuxSession === target || s.name === target) ?? null;
  }
  return opts.liveSessions.find((s) => s.tmuxSession === target) ?? null;
}

/** The plain refusal: what happened, and the route that delivers to that session. */
export function sameAgentThreadlineRefusal(session: LiveSessionName, machineId: string | null): string {
  const machine = machineId ? ` and to.machine "${machineId}"` : '';
  return `"${session.tmuxSession}" is one of this agent's own sessions. Threadline only reaches other agents, `
    + 'so nothing was sent and no approval was asked. Send this message with POST /messages/send to session '
    + `"${session.tmuxSession}"${machine} (type handoff).`;
}
