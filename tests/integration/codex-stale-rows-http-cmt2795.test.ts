import { expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { EARLIER_SESSION_ROW_GRACE_MS } from '../../src/core/SessionManager.js';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';

// CMT-2795 through the real HTTP status route: a row queued for an earlier
// session under the same name is closed by the drain (never typed), and the
// operator-facing status shows it as dispatch-failed instead of waiting.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

it('inbound delivery status shows an earlier session\'s queued row closed, not waiting', async () => {
  const f = codexFollowupFixture();
  ProcessIntegrity.reset();
  ProcessIntegrity.initialize('1.3.1989', null);
  try {
    const startedMs = Date.now() - 60_000;
    f.project.state.saveSession({ ...f.session, startedAt: new Date(startedMs).toISOString() });
    const { manager, seam, paste, store } = f.boot();
    const key = (manager as unknown as { inboundDeliveryHmacKey: string }).inboundDeliveryHmacKey;
    const row = store.prepare({ conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli', envelope: 'stale', hmacKey: key });
    (store as unknown as { db: { prepare(s: string): { run(...a: unknown[]): unknown } } }).db
      .prepare('UPDATE inbound_delivery SET created_at = ? WHERE delivery_id = ?')
      .run(startedMs - EARLIER_SESSION_ROW_GRACE_MS - 1, row.deliveryId);
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectName: 'fixture', projectDir: f.project.dir, stateDir: f.project.stateDir, port: 0, authToken: 'fixture' },
      sessionManager: manager, state: f.project.state, telegram: null, scheduler: null,
      currentInboundByTopic: new Map(), startTime: new Date(),
    } as unknown as RouteContext));
    const before = await request(app).get('/sessions/inbound-delivery-status').set('Authorization', 'Bearer fixture');
    expect(before.body).toMatchObject({ enabled: true, deliveriesByState: { prepared: 1 } });
    seam.dispatchPreparedInboundDeliveries();
    const after = await request(app).get('/sessions/inbound-delivery-status').set('Authorization', 'Bearer fixture');
    expect(after.status).toBe(200);
    expect(after.body.deliveriesByState).toMatchObject({ 'dispatch-failed': 1 });
    expect(after.body.deliveriesByState.prepared ?? 0).toBe(0);
    expect(paste).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
    f.cleanup();
    ProcessIntegrity.reset();
  }
});
