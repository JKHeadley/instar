/**
 * Round 11, independent review (MEDIUM): a re-invocation or a pushed readback result goes only to the session that
 * really asked. The session NAME a caller sends is caller-supplied, so it is never the binding. The binding is the
 * server-issued session id (INSTAR_SESSION_ID, set by the spawn and recorded as the session's id), captured at proposal:
 * the caller sends it, and it is accepted only when it names a session running on this machine whose name matches the
 * name sent. Round 14: the name is required (a missing or empty name binds nothing), so an id alone, read from another
 * session's environment or a log, cannot bind a delivery without also naming that session. Delivery resolves that id again and sends only to a running session with that exact id. A name with no
 * matching id, a plain name (records from before round 11), or an id that is no longer running: nothing is pushed; the
 * request reaches the Chief of Staff's path and the caller's capability still reads its result.
 */

export interface RunningSessionRef { id: string; tmuxSession: string }

const PREFIX = 'sid:';
const ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

/** At proposal: the bound caller (`sid:<id>`), or undefined when the caller's id is missing, unknown, or names another session. */
export function bindCaller(sessionId: unknown, sessionName: unknown, running: readonly RunningSessionRef[]): string | undefined {
  if (typeof sessionId !== 'string' || !ID_RE.test(sessionId)) return undefined;
  const s = running.find((r) => r.id === sessionId);
  if (!s) return undefined;
  if (typeof sessionName !== 'string' || sessionName === '' || sessionName !== s.tmuxSession) return undefined;
  return `${PREFIX}${s.id}`;
}

/** At delivery: the tmux session to send to, or null when the bound id is not running here (or the value is not a binding). */
export function resolveBoundCaller(bound: string, running: readonly RunningSessionRef[]): string | null {
  if (typeof bound !== 'string' || !bound.startsWith(PREFIX)) return null;
  const id = bound.slice(PREFIX.length);
  if (!ID_RE.test(id)) return null;
  return running.find((r) => r.id === id)?.tmuxSession ?? null;
}
