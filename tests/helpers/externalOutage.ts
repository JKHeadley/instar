/**
 * Decide whether a failed live call is a CONFIRMED outage of an external
 * service, so a live test may skip instead of failing a shared run.
 *
 * The `host` tag must name the host that actually answered (the final URL
 * after redirects), so a redirect to another host's 5xx is not an outage.
 *
 * Narrow on purpose. An outage is only:
 *   - an error tagged with the expected `host` AND an HTTP `status` of 5xx or 429, or
 *   - an error tagged with the expected `host` whose cause chain carries a
 *     network-level failure code (refused, reset, DNS, timeout, unreachable), or
 *   - an error tagged with the expected `host` whose `telegraphError` is exactly
 *     'PAGE_SAVE_FAILED' (Telegraph's own storage failing, not our request).
 * Any other API error code (CONTENT_TOO_BIG, ACCESS_TOKEN_INVALID, ...) fails.
 * Everything else is ours to fix and must fail: any 4xx other than 429, an
 * error without the host tag (our own TypeError, a parser fault, an assertion),
 * or a 5xx from a different host.
 */

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
]);

function hasNetworkCode(err: unknown): boolean {
  let cur: unknown = err;
  for (let depth = 0; depth < 5 && cur && typeof cur === 'object'; depth++) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === 'string' && NETWORK_CODES.has(code)) return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}

export function isConfirmedExternalOutage(err: unknown, host: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { host?: unknown; status?: unknown; cause?: unknown; telegraphError?: unknown };
  if (e.host !== host) return false;
  if (e.telegraphError !== undefined) return e.telegraphError === 'PAGE_SAVE_FAILED';
  if (typeof e.status === 'number') return e.status === 429 || (e.status >= 500 && e.status <= 599);
  return hasNetworkCode(e.cause);
}
