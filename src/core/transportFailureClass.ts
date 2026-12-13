/**
 * A fixed label for why a network request failed: never the error's own text, so it is safe in an
 * error code or a record. Added after graph test failures on 12 Dec 2026 recorded only
 * `TypeError: fetch failed` or `graph-peer-unavailable`, which cannot tell a timeout from a reset.
 */
export type TransportFailureClass = 'timeout' | 'aborted' | 'reset' | 'refused' | 'unreachable' | 'closed' | 'other';

export function transportFailureClass(error: unknown): TransportFailureClass {
  const name = error instanceof Error ? error.name : '';
  if (name === 'TimeoutError') return 'timeout';
  if (name === 'AbortError') return 'aborted';
  const cause = error instanceof Error ? (error as { cause?: unknown }).cause : undefined;
  const code = cause && typeof cause === 'object' ? (cause as { code?: unknown }).code : undefined;
  switch (code) {
    case 'ECONNRESET': case 'EPIPE': case 'UND_ERR_SOCKET': return 'reset';
    case 'ECONNREFUSED': return 'refused';
    case 'ENOTFOUND': case 'EHOSTUNREACH': case 'ENETUNREACH': case 'EAI_AGAIN': return 'unreachable';
    case 'UND_ERR_CLOSED': return 'closed';
    case 'ETIMEDOUT': case 'UND_ERR_CONNECT_TIMEOUT': case 'UND_ERR_HEADERS_TIMEOUT': case 'UND_ERR_BODY_TIMEOUT': return 'timeout';
    default: return 'other';
  }
}
