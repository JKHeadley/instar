/**
 * Layer 1c tests — GET /whoami authenticated identity probe.
 *
 * Spec: docs/specs/telegram-delivery-robustness.md § Layer 1c.
 *
 * Contract:
 *   - Returns { agentId, port } on success — version is deliberately omitted
 *     to avoid /whoami doubling as a CVE-targeting oracle for an authed peer
 *     whose token has been stolen.
 *   - Requires X-Instar-AgentId header (no deprecation exception).
 *   - Rate-limited to 1 req/s per (agent-id, remoteAddress) pair so a single
 *     noisy caller can't starve the budget for legitimate sentinel callers.
 */

import { describe, it, expect, onTestFinished, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createWhoamiHandler } from '../../src/server/routes.js';

function buildApp(agentId = 'echo', port = 4042, version = '0.99.0') {
  const app = express();
  app.get('/whoami', createWhoamiHandler({ agentId, port, configVersion: version }));
  return app;
}

describe('GET /whoami', () => {
  it('returns the expected shape on a clean authenticated request', async () => {
    const app = buildApp('echo', 4042, '1.2.3');
    const res = await request(app).get('/whoami').set('X-Instar-AgentId', 'echo');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      agentId: 'echo',
      port: 4042,
    });
    // Version is deliberately not exposed — see route header comment.
    expect(res.body.version).toBeUndefined();
  });

  it('returns 403 agent_id_header_required when X-Instar-AgentId is missing', async () => {
    const app = buildApp('echo');
    const res = await request(app).get('/whoami');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('agent_id_header_required');
    expect(res.body.expected).toBe('echo');
  });

  it('returns 403 agent_id_mismatch when the header value does not match', async () => {
    const app = buildApp('echo');
    const res = await request(app).get('/whoami').set('X-Instar-AgentId', 'cheryl');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('agent_id_mismatch');
    expect(res.body.expected).toBe('echo');
  });

  it('rate-limits to 1 req/s per source agent-id', async () => {
    // The clock stands still: the second request is inside the 1s window however slow the computer is.
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => { vi.useRealTimers(); });
    const app = buildApp('echo');
    const first = await request(app).get('/whoami').set('X-Instar-AgentId', 'echo');
    expect(first.status).toBe(200);
    // Must be 429 with retry hint.
    const second = await request(app).get('/whoami').set('X-Instar-AgentId', 'echo');
    expect(second.status).toBe(429);
    expect(second.body.error).toMatch(/Rate limit/i);
    expect(typeof second.body.retryAfterMs).toBe('number');
    expect(second.body.retryAfterMs).toBeGreaterThan(0);
    expect(second.body.retryAfterMs).toBeLessThanOrEqual(1000);
  });

  it('limits each agent and client address independently for exactly one second', async () => {
    const app = express();
    // Only this loopback fixture acts as a proxy for two client addresses.
    app.set('trust proxy', 'loopback');
    const identity = { agentId: 'echo', port: 4042 };
    app.get('/whoami', createWhoamiHandler(identity));
    const probe = (address: string) => request(app).get('/whoami')
      .set('X-Instar-AgentId', identity.agentId)
      .set('X-Forwarded-For', address);
    const first = '192.0.2.1';
    const second = '192.0.2.2';
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      expect((await probe(first)).status).toBe(200);
      expect((await probe(first)).status).toBe(429);
      clock.mockReturnValue(start + 200);
      expect((await probe(second)).status).toBe(200);
      expect((await probe(second)).status).toBe(429);

      // Keep the same handler and bucket map. Change the expected identity
      // between requests so both headers pass the real identity check.
      identity.agentId = 'cheryl';
      clock.mockReturnValue(start + 300);
      const other = await probe(first);
      expect(other.status).toBe(200);
      expect(other.body.agentId).toBe('cheryl');
      expect((await probe(first)).status).toBe(429);

      identity.agentId = 'echo';
      clock.mockReturnValue(start + 999);
      const early = await probe(first);
      expect(early.status).toBe(429);
      expect(early.body.retryAfterMs).toBe(1);
      clock.mockReturnValue(start + 1000);
      expect((await probe(first)).status).toBe(200);
      expect((await probe(first)).status).toBe(429);
      // The two later windows must stay closed on their own schedules.
      const laterAddress = await probe(second);
      expect(laterAddress.status).toBe(429);
      expect(laterAddress.body.retryAfterMs).toBe(200);
      identity.agentId = 'cheryl';
      const laterAgent = await probe(first);
      expect(laterAgent.status).toBe(429);
      expect(laterAgent.body.retryAfterMs).toBe(300);
    } finally {
      clock.mockRestore();
    }
  });
});
