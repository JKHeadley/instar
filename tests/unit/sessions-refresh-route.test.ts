import { waitFor } from '../helpers/setup.js';
/**
 * Server-side tests for POST /sessions/refresh.
 *
 * Stands up an express app with the real router and a minimal RouteContext
 * (only sessionRefresh + config). Verifies validation, the 202 ack, and
 * that refreshSession() is invoked async after the response flushes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';

interface MockSessionRefresh {
  refreshSession: ReturnType<typeof vi.fn>;
  precheckRefusal: ReturnType<typeof vi.fn>;
}

interface Server { url: string; close: () => Promise<void>; }

async function listen(app: express.Express): Promise<Server> {
  return new Promise(resolve => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>(r => srv.close(() => r())),
      });
    });
  });
}

function buildApp(sessionRefresh: MockSessionRefresh | null): express.Express {
  const app = express();
  // Match production body limit (AgentServer uses 12mb) so the route's own
  // size validation is what rejects oversized payloads, not the bodyParser.
  app.use(express.json({ limit: '12mb' }));
  const ctx: any = {
    sessionRefresh,
    config: { authToken: 'test', stateDir: '/tmp', port: 0 },
    stateDir: '/tmp',
  };
  const router = createRoutes(ctx);
  app.use(router);
  return app;
}

describe('POST /sessions/refresh', () => {
  let sessionRefresh: MockSessionRefresh;
  let server: Server;

  beforeEach(async () => {
    sessionRefresh = {
      refreshSession: vi.fn().mockResolvedValue({ ok: true, newSessionName: 'new', topicId: 9235 }),
      precheckRefusal: vi.fn().mockReturnValue(null),
    };
    server = await listen(buildApp(sessionRefresh));
  });

  afterEach(async () => {
    await server.close();
    vi.useRealTimers();
  });

  async function api(path: string, body: unknown) {
    const res = await fetch(server.url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, body: json };
  }

  it('returns 400 when sessionName is missing', async () => {
    const r = await api('/sessions/refresh', { followUpPrompt: 'hi' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/sessionName/i);
  });

  it('returns 400 when sessionName has invalid characters', async () => {
    const r = await api('/sessions/refresh', { sessionName: 'bad name with spaces' });
    expect(r.status).toBe(400);
  });

  it('returns 400 when followUpPrompt is too large', async () => {
    const big = 'x'.repeat(500_001);
    const r = await api('/sessions/refresh', { sessionName: 'ok', followUpPrompt: big });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/followUpPrompt/);
  });

  it('returns 202 immediately on valid input', async () => {
    const r = await api('/sessions/refresh', { sessionName: 'echo-qalatra', followUpPrompt: 'continue' });
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ ok: true, message: 'Refresh scheduled', sessionName: 'echo-qalatra', fresh: false });
  });

  it('returns 400 when fresh is not a boolean', async () => {
    const r = await api('/sessions/refresh', { sessionName: 'echo-qalatra', fresh: 'yes' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/fresh/);
  });

  it('forwards fresh:true to refreshSession (poisoned-transcript recovery path)', async () => {
    const r = await api('/sessions/refresh', { sessionName: 'echo-exo-3-0', fresh: true, reason: 'aup-rejection wedge' });
    expect(r.status).toBe(202);
    expect(r.body.fresh).toBe(true);

    await waitFor(() => sessionRefresh.refreshSession.mock.calls.length > 0, 2000);
    expect(sessionRefresh.refreshSession).toHaveBeenCalledWith(
      expect.objectContaining({ sessionName: 'echo-exo-3-0', fresh: true, reason: 'aup-rejection wedge' }),
    );
  });

  it('invokes sessionRefresh.refreshSession asynchronously after the response', async () => {
    const r = await api('/sessions/refresh', { sessionName: 'echo-qalatra', followUpPrompt: 'continue', reason: 'mcp-install' });
    expect(r.status).toBe(202);

    // Wait for the refresh scheduled after the response.
    await waitFor(() => sessionRefresh.refreshSession.mock.calls.length > 0, 2000);
    expect(sessionRefresh.refreshSession).toHaveBeenCalledWith({
      sessionName: 'echo-qalatra',
      followUpPrompt: 'continue',
      reason: 'mcp-install',
      // swap-continuity-antithrash §4.5: the route now always forwards the
      // work-gate flags — fresh passes through as given (absent here) and
      // force is pinned to a strict boolean (default false).
      fresh: undefined,
      force: false,
    });
  });

  // EVO-025: refusals are answered synchronously, never as a 202 that is
  // later refused only in server.log.
  it('returns 409 not_telegram_bound (not 202) for a name the resolver cannot bind', async () => {
    sessionRefresh.precheckRefusal.mockReturnValue({
      ok: false,
      code: 'not_telegram_bound',
      message: 'Session "Jev" is not bound to a Telegram topic; cannot self-refresh. "Jev" looks like a display name — pass the tmux session name instead ("echo-jev"; see tmuxSession in GET /sessions).',
    });
    const r = await api('/sessions/refresh', { sessionName: 'Jev' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('not_telegram_bound');
    expect(r.body.error).toContain('echo-jev');

    await new Promise(resolve => setTimeout(resolve, 600)); // fixed-wait-ok: observe that a refused refresh never schedules a call during this period
    expect(sessionRefresh.refreshSession).not.toHaveBeenCalled();
  });

  it('returns 429 when the rate guard would refuse', async () => {
    sessionRefresh.precheckRefusal.mockReturnValue({ ok: false, code: 'rate_limited', message: 'Refresh rate limit exceeded' });
    const r = await api('/sessions/refresh', { sessionName: 'echo-qalatra' });
    expect(r.status).toBe(429);
    expect(r.body.code).toBe('rate_limited');
  });

  it('returns 503 when sessionRefresh is not wired', async () => {
    await server.close();
    server = await listen(buildApp(null));
    const r = await api('/sessions/refresh', { sessionName: 'echo-qalatra' });
    expect(r.status).toBe(503);
    expect(r.body.error).toMatch(/not enabled/i);
  });
});
