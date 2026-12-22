/**
 * callerConversation — which conversation the calling session works in, for the Chief of Staff routes that only a
 * project's, a reviewer's or the Chief's own session may use (docs/specs/cos-measured-done-items.md §2.1,
 * docs/specs/needs-you-owner-source-adapters.md §6).
 *
 * A session with a limited audience holds a scoped token, and its place binding answers this. Every other session holds
 * the full agent key, which names nobody, so it also sends its server-issued id and its name (`X-Instar-Session-Id`,
 * `X-Session-Name`). Both must match one running session (`bindCaller`), the live session of that name must still carry
 * that id, and the live topic registry must tie the session and its topic to each other in both directions. Nothing in
 * the request names a conversation, and a missing or unreadable answer binds nobody.
 *
 * This is a record of who acted, not a proof: Echo's sessions share one OS user and one key, so one of them could send
 * another's values. For an item that moves to agents, the owner's notice and one-tap restore cover that. The other
 * writes (a classification, a review, a report, a project question) have no such notice; they never take an item off the
 * owner's list by themselves.
 */
import { bindCaller, resolveBoundCaller } from '../core/trustJourney/prDescriptionCallerBinding.js';

export interface CallerSession { placeKey: string | null; sessionId?: string | null }

export interface CallerConversationDeps {
  /** The scoped session the auth middleware resolved, if any. */
  scoped: CallerSession | null | undefined;
  /** True only when the auth middleware accepted the full agent key on this request. */
  fullKey: boolean;
  /** The `X-Instar-Session-Id` header. */
  sessionId: unknown;
  /** The `X-Session-Name` header. */
  sessionName: unknown;
  /** The server's running rows. A row can briefly outlive its session; `liveSessionHasId` settles that. */
  running: () => ReadonlyArray<{ id: string; tmuxSession: string }>;
  liveSessionHasId: (tmuxSession: string, sessionId: string) => Promise<boolean>;
  topicForSession: (tmuxSession: string) => number | null | undefined;
  sessionForTopic: (topicId: number) => string | null | undefined;
}

export async function resolveCallerSession(d: CallerConversationDeps): Promise<CallerSession | undefined> {
  // A scoped session is only ever its own binding: headers never widen it.
  if (d.scoped) return d.scoped;
  if (!d.fullKey) return undefined;
  try {
    const running = d.running();
    const bound = bindCaller(d.sessionId, d.sessionName, running);
    const tmux = bound ? resolveBoundCaller(bound, running) : null;
    const id = String(d.sessionId);
    if (!tmux || !(await d.liveSessionHasId(tmux, id))) return undefined;
    // Read after the wait, so a topic released or handed on meanwhile no longer counts.
    const topic = d.topicForSession(tmux) ?? null;
    if (topic === null || d.sessionForTopic(topic) !== tmux) return undefined;
    return { placeKey: `telegram:topic:${topic}`, sessionId: id };
  } catch { return undefined; } // @silent-fallback-ok: an unreadable registry binds no caller, so the route refuses
}
