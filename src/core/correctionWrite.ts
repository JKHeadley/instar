/**
 * correction-write: a write on one correction case that lives on another machine, over the signed mesh.
 *
 * Machine tokens are not shared, so the proxied claim of the failure-callout investigator got HTTP 403 from every
 * other machine. The asking machine names one of four writes and the case; the answering machine calls its OWN
 * existing route on 127.0.0.1 with its own token, so that route's checks (fields, version, attempts, switch) decide
 * exactly as they do for a local caller. No token travels, nothing is repeated, and no other route is reachable.
 */
import { readBounded, redactPoolRouteBody, POOL_ROUTE_GET_MAX_BYTES, type PoolRouteGetAnswer } from './poolRouteGet.js';

export type CorrectionWriteAction = 'check' | 'claim' | 'resume' | 'failure-case';

const WRITES: ReadonlyMap<unknown, { method: 'POST' | 'PATCH'; route: string }> = new Map([
  ['check', { method: 'POST', route: 'failure-investigation/check' }],
  ['claim', { method: 'POST', route: 'failure-investigation/claim' }],
  ['resume', { method: 'POST', route: 'failure-investigation/resume' }],
  ['failure-case', { method: 'PATCH', route: 'failure-case' }],
]);
const CASE_ID = /^CORR-[A-Za-z0-9._-]{1,150}$/;

export function createCorrectionWriteHandler(o: {
  baseUrl: string;
  token: string;
  agentId: string;
  clean: (text: string) => string;
  fetchImpl?: typeof fetch;
}): (raw: unknown) => Promise<PoolRouteGetAnswer> {
  return async (raw) => {
    const { action, id, body } = (raw ?? {}) as { action?: unknown; id?: unknown; body?: unknown };
    const write = WRITES.get(action);
    if (!write || typeof id !== 'string' || !CASE_ID.test(id) || !body || typeof body !== 'object') return { ok: false, reason: 'not-a-correction-write' };
    try {
      const r = await (o.fetchImpl ?? fetch)(`${o.baseUrl}/corrections/${id}/${write.route}`, {
        method: write.method, redirect: 'error', signal: AbortSignal.timeout(5_000), body: JSON.stringify(body),
        headers: { Authorization: `Bearer ${o.token}`, 'X-Instar-AgentId': o.agentId, 'X-Instar-Request': '1', 'Content-Type': 'application/json' },
      });
      const text = await readBounded(r, POOL_ROUTE_GET_MAX_BYTES);
      return text === null ? { ok: false, reason: 'too-large' } : { ok: true, status: r.status, body: redactPoolRouteBody(text, o.clean) };
    } catch {
      return { ok: false, reason: 'local-write-failed' }; // @silent-fallback-ok: the asker reports it as unknown and rereads before any retry
    }
  };
}
