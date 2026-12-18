/**
 * Bounded, allowlisted description of the feedback inbox drainer's status, for test failure
 * messages. It names counts and an error CATEGORY only: never the raw error text, a URL, a path or
 * any report content, so a missed drain can say why without leaking anything into a failure summary.
 */

const COUNT_FIELDS = ['drained', 'duplicates', 'quarantined', 'errors', 'ticks'] as const;
const BLOB_OPERATIONS = new Set(['list', 'put', 'fetchContent', 'delete']);
/** Exact network and undici codes reported by name; any other UND_ERR_* is the fixed 'undici-other'. */
const KNOWN_CODES = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EHOSTUNREACH', 'EADDRNOTAVAIL',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_CLOSED', 'UND_ERR_ABORTED',
]);

/** Maps the drainer's lastError to a fixed category. Unknown text becomes 'other'. */
export function inboxErrorCategory(lastError: unknown): string {
  if (lastError === null || lastError === undefined || lastError === '') return 'none';
  if (typeof lastError !== 'string') return 'other';
  const blob = /^blob ([A-Za-z]{1,20}) failed: HTTP (\d{3})\b/.exec(lastError);
  if (blob && BLOB_OPERATIONS.has(blob[1])) return `http-${blob[2]}-${blob[1]}`;
  for (const token of lastError.match(/\b[A-Z][A-Z_]{2,40}\b/g) ?? []) {
    if (KNOWN_CODES.has(token)) return token;
  }
  if (/\bUND_ERR_/.test(lastError)) return 'undici-other';
  if (/\bfetch failed\b/.test(lastError)) return 'fetch-failed';
  if (/\babort/i.test(lastError)) return 'aborted';
  return 'other';
}

function count(value: unknown): string {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? String(value) : 'unknown';
}

/** One line: route status, running, each allowlisted count, whether a tick was seen, error category. */
export function summarizeInboxStatus(body: unknown, httpStatus?: number): string {
  const route = typeof httpStatus === 'number' && Number.isInteger(httpStatus) ? ` http=${httpStatus}` : '';
  if (!body || typeof body !== 'object' || Array.isArray(body)) return `inbox status:${route} unavailable`;
  const row = body as Record<string, unknown>;
  const running = typeof row.running === 'boolean' ? String(row.running) : 'unknown';
  const counts = COUNT_FIELDS.map((field) => `${field}=${count(row[field])}`).join(' ');
  const tickSeen = typeof row.lastTickAt === 'string' && row.lastTickAt.length > 0;
  return `inbox status:${route} running=${running} ${counts} tickSeen=${tickSeen} lastError=${inboxErrorCategory(row.lastError)}`;
}
