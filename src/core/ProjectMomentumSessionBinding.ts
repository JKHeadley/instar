/**
 * Session-to-project resolver for Project Momentum write routes
 * (docs/specs/project-momentum-registry-additions.md §7 Write).
 *
 * Identity comes from the per-session bind token (`INSTAR_BIND_TOKEN`, src/core/conversationBindToken.ts).
 * The server mints it at spawn and delivers it only through the spawned session's environment, never
 * over a route, and verifies it statelessly (HMAC). Its payload names the tmux session and the session's
 * own bootstrap conversation ids. A session can write only to a project whose conversation is one of
 * its own, that is a confirmed and open Chief of Staff binding, and whose tmux session is still running.
 * No client-chosen id is ever trusted.
 *
 * Pure: every lookup is injected.
 */
import { isValidConversationKey } from './ChiefOfStaffStore.js';
import type { BindTokenPayload } from './conversationBindToken.js';

export interface SessionBindingLookups {
  /** Verify a bind token; null when it is forged, malformed or signed by another secret. */
  verifyBindToken(token: string): BindTokenPayload | null;
  /** The running session with this tmux name on this machine, with its start time; null when none. */
  runningSession(tmuxSession: string): { startedAt: string } | null;
  /** Map one bootstrap conversation id to its conversation key (a Telegram topic, or an app conversation alias). */
  conversationKeyForId(id: number): string | null;
  /** The Chief of Staff binding for a conversation key; null when unbound. May throw when unreadable. */
  bindingFor(conversationKey: string): { closed: boolean } | null;
}

/** How far before the session record's start time a spawn token may be minted (the mint precedes the record). */
export const TOKEN_SPAWN_SLACK_MS = 2 * 60_000;

export type SessionBindingResult =
  | { ok: true; conversationKey: string; tmuxSession: string }
  | { ok: false; reason: 'bad-token' | 'session-not-running' | 'token-from-earlier-session' | 'not-this-sessions-conversation' | 'invalid-key' | 'not-a-project' | 'project-closed' };

export function resolveSessionBinding(bindToken: string, requestedKey: string, lookups: SessionBindingLookups): SessionBindingResult {
  const payload = lookups.verifyBindToken(bindToken);
  if (!payload) return { ok: false, reason: 'bad-token' };
  if (!isValidConversationKey(requestedKey)) return { ok: false, reason: 'invalid-key' };
  const live = lookups.runningSession(payload.sessionName);
  if (!live) return { ok: false, reason: 'session-not-running' };
  // A token minted for an EARLIER session that reused this tmux name is refused: the token must
  // have been minted at (or after) this session's own spawn. Slack covers spawn bookkeeping order.
  const minted = Date.parse(payload.mintedAt); const started = Date.parse(live.startedAt);
  if (!Number.isFinite(minted) || !Number.isFinite(started) || minted < started - TOKEN_SPAWN_SLACK_MS) return { ok: false, reason: 'token-from-earlier-session' };
  const own = payload.bootstrapConversationIds.some((id) => lookups.conversationKeyForId(id) === requestedKey);
  if (!own) return { ok: false, reason: 'not-this-sessions-conversation' };
  const binding = lookups.bindingFor(requestedKey);
  if (!binding) return { ok: false, reason: 'not-a-project' };
  if (binding.closed) return { ok: false, reason: 'project-closed' };
  return { ok: true, conversationKey: requestedKey, tmuxSession: payload.sessionName };
}

export type SessionConversationsResult =
  | { ok: true; tmuxSession: string; conversationKeys: string[] }
  | { ok: false; reason: 'bad-token' | 'session-not-running' | 'token-from-earlier-session' };

/**
 * The conversations a bind token's session owns (s12 §2a, §3 acknowledgements): the same token checks as a write
 * (HMAC, a running session, minted at or after its spawn), without requiring a Chief of Staff project binding, since
 * the Chief of Staff's or a Stewardship conversation is not itself a tracked project.
 */
export function resolveSessionConversations(bindToken: string, lookups: Pick<SessionBindingLookups, 'verifyBindToken' | 'runningSession' | 'conversationKeyForId'>): SessionConversationsResult {
  const payload = lookups.verifyBindToken(bindToken);
  if (!payload) return { ok: false, reason: 'bad-token' };
  const live = lookups.runningSession(payload.sessionName);
  if (!live) return { ok: false, reason: 'session-not-running' };
  const minted = Date.parse(payload.mintedAt); const started = Date.parse(live.startedAt);
  if (!Number.isFinite(minted) || !Number.isFinite(started) || minted < started - TOKEN_SPAWN_SLACK_MS) return { ok: false, reason: 'token-from-earlier-session' };
  const keys = payload.bootstrapConversationIds.map((id) => lookups.conversationKeyForId(id)).filter((k): k is string => !!k && isValidConversationKey(k));
  return { ok: true, tmuxSession: payload.sessionName, conversationKeys: [...new Set(keys)] };
}
