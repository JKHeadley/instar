/**
 * follow-me-action: start, finish or cancel an account sign-in on another machine of this agent.
 *
 * The owner's one dashboard relays these three steps to the machine that owns the login pane. The relay
 * sent the asking machine's own API token, and machines do not share tokens, so the other one refused it
 * with 403. The step now travels as one signed command; the receiving machine calls its own existing route
 * with its own token on 127.0.0.1, so every check of that route stays: the mandate for a start, the live
 * pane and the email check for a code. The command names one of three steps with exactly its fields.
 */

export type FollowMeAction =
  | { action: 'start'; mandateId: string; accountId: string }
  | { action: 'submit-code'; id: string; code: string }
  | { action: 'cancel'; id: string };

export type FollowMeActionCommand = { type: 'follow-me-action' } & FollowMeAction;

export interface FollowMeAnswer { status: number; body: Record<string, unknown> }

type SendSigned = (machineId: string, command: FollowMeActionCommand, timeoutMs: number) => Promise<{ ok: boolean; result?: unknown }>;

const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 4096;

/** The local route and body of one step, or null when it is not exactly one of the three. */
export function followMeActionRequest(raw: unknown): { path: string; body: Record<string, string> } | null {
  const c = (raw ?? {}) as Record<string, unknown>;
  if (c.action === 'start') {
    return text(c.mandateId) && text(c.accountId)
      ? { path: '/subscription-pool/follow-me/enroll/start', body: { mandateId: c.mandateId, accountId: c.accountId } }
      : null;
  }
  // encodeURIComponent leaves '.' and '..' alone, and a URL would resolve them to another route.
  if (!text(c.id) || c.id === '.' || c.id === '..') return null;
  const base = `/subscription-pool/follow-me/enroll/${encodeURIComponent(c.id)}`;
  if (c.action === 'submit-code') return text(c.code) ? { path: `${base}/submit-code`, body: { code: c.code } } : null;
  return c.action === 'cancel' ? { path: `${base}/cancel`, body: {} } : null;
}

/** POST one step to a machine's route. Throws on a transport error or when the time is up. */
export async function postFollowMeAction(
  target: { baseUrl: string; token: string; timeoutMs: number },
  raw: unknown,
): Promise<FollowMeAnswer> {
  const request = followMeActionRequest(raw);
  if (!request) return { status: 400, body: { error: 'not a valid sign-in step' } };
  const r = await fetch(`${target.baseUrl}${request.path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${target.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(request.body),
    signal: AbortSignal.timeout(target.timeoutMs),
  });
  return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

/**
 * Relay one step to the machine that owns the login. This machine itself, or an agent without a signed
 * connection: the plain request as before. Any other machine: the signed command, and only that.
 */
export async function relayFollowMeAction(
  target: { baseUrl: string; token: string; timeoutMs: number; machineId: string | null; signed: SendSigned | null },
  action: FollowMeAction,
): Promise<FollowMeAnswer> {
  if (!target.machineId || !target.signed) return postFollowMeAction(target, action);
  const sent = await target.signed(target.machineId, { type: 'follow-me-action', ...action }, target.timeoutMs);
  const answer = sent.result as FollowMeAnswer | null | undefined;
  if (sent.ok && typeof answer?.status === 'number' && answer.body && typeof answer.body === 'object') return answer;
  return { status: 502, body: { error: 'the machine doing the sign-in did not take this step — try again; if it stays so, that machine needs its update' } };
}
