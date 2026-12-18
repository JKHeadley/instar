import { describe, expect, it } from 'vitest';
import { inboxErrorCategory, summarizeInboxStatus } from '../helpers/inboxDrainDiagnostics.js';

describe('inbox drain diagnostics (test helper)', () => {
  it('maps the drainer error text to a fixed category', () => {
    expect(inboxErrorCategory(null)).toBe('none');
    expect(inboxErrorCategory('')).toBe('none');
    expect(inboxErrorCategory('blob list failed: HTTP 500 — upstream detail /private/path')).toBe('http-500-list');
    expect(inboxErrorCategory('blob fetchContent failed: HTTP 404 — gone')).toBe('http-404-fetchContent');
    expect(inboxErrorCategory('blob unknownOp failed: HTTP 500 — x')).toBe('other');
    expect(inboxErrorCategory('connect ECONNREFUSED 127.0.0.1:61234')).toBe('ECONNREFUSED');
    expect(inboxErrorCategory('fetch failed')).toBe('fetch-failed');
    expect(inboxErrorCategory('This operation was aborted')).toBe('aborted');
    expect(inboxErrorCategory('report text: please help /Users/someone/secret.json')).toBe('other');
    expect(inboxErrorCategory({ message: 'x' })).toBe('other');
    expect(inboxErrorCategory('fetch failed: UND_ERR_HEADERS_TIMEOUT')).toBe('UND_ERR_HEADERS_TIMEOUT');
    // Unknown upper-case tokens never pass through as a category.
    expect(inboxErrorCategory('UND_ERR_PRIVATE_VALUE leaked')).toBe('undici-other');
    expect(inboxErrorCategory('SECRET_TOKEN_VALUE rejected')).toBe('other');
    expect(inboxErrorCategory('EPRIVATE: something')).toBe('other');
  });

  it('summarizes counts and the category only, never raw text, paths or unknown fields', () => {
    const line = summarizeInboxStatus({
      running: true, drained: 0, duplicates: 0, quarantined: 0, errors: 1, ticks: 1,
      lastTickAt: '2026-12-16T22:06:10.000Z', lastDrainAt: null,
      lastError: 'blob list failed: HTTP 503 — /private/tmp/lv-tmp-x/store detail',
      prefix: 'inbox/secret-prefix', extra: 'report body text',
    }, 200);
    expect(line).toBe('inbox status: http=200 running=true drained=0 duplicates=0 quarantined=0 errors=1 ticks=1 tickSeen=true lastError=http-503-list');
    expect(line).not.toMatch(/private|secret|report body|lv-tmp/);
  });

  it('reports unknown for malformed counts and unavailable for a missing body', () => {
    expect(summarizeInboxStatus({ drained: '6', errors: -1, ticks: 1.5 })).toBe(
      'inbox status: running=unknown drained=unknown duplicates=unknown quarantined=unknown errors=unknown ticks=unknown tickSeen=false lastError=none');
    expect(summarizeInboxStatus(undefined, 503)).toBe('inbox status: http=503 unavailable');
    expect(summarizeInboxStatus(['x'])).toBe('inbox status: unavailable');
  });
});
