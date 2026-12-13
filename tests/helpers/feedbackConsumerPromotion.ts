import request from 'supertest';
import type { Express } from 'express';

/**
 * Feedback background work (the inbox drain, drain / triage / execute ticks) answers at once and
 * finishes later, with no completion promise for the HTTP caller. Wait on the observable result up
 * to a deadline, and fail naming what was last seen. A fixed poll count (100 x 20 ms, 300 x 10 ms)
 * ran out on a loaded machine and the test carried on against work that had not happened yet
 * (main 4729b502, 2026-12-12 08:14Z; main 95305b7e, 2026-11-28).
 */
export const FEEDBACK_BACKGROUND_DEADLINE_MS = 30_000;
const POLL_MS = 25;
export async function waitForFeedbackBackground<T>(label: string, probe: () => Promise<T> | T, done: (value: T) => boolean,
  describeLast: (value: T) => string = (value) => JSON.stringify(value)): Promise<T> {
  const startedAt = Date.now();
  let last = await probe();
  while (!done(last) && Date.now() - startedAt < FEEDBACK_BACKGROUND_DEADLINE_MS) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    last = await probe();
  }
  if (!done(last)) throw new Error(`${label} not reached within ${FEEDBACK_BACKGROUND_DEADLINE_MS} ms; last seen: ${String(describeLast(last)).slice(0, 600)}`);
  return last;
}

/**
 * Promote the feedback consumer the way an operator now must: run simulation
 * drain ticks until the server proposes a batch, then promote with that exact
 * proposalSetHash and bound. Returns the proposal and the promote response.
 */
export async function promoteConsumerFromProposal(app: Express, opts: {
  auth: string;
  pin: string;
  agentId: string;
  operatorDecisionId: string;
  noncePrefix: string;
  maxTicks?: number;
}): Promise<{ proposal: Record<string, unknown>; promote: request.Response }> {
  const H = { Authorization: `Bearer ${opts.auth}` };
  const HX = { ...H, 'X-Instar-Request': '1' };
  let proposal = (await request(app).get('/feedback-factory/consumer/promotion/proposal').set(H)).body as Record<string, unknown>;
  for (let tick = 0; tick < (opts.maxTicks ?? 5) && proposal.state !== 'pending'; tick++) {
    const nonce = `${opts.noncePrefix}-${String(tick).padStart(4, '0')}`;
    const started = await request(app).post('/feedback-factory/drain/tick')
      .set({ ...HX, 'X-Instar-AgentId': opts.agentId, 'X-Instar-Request-Nonce': nonce });
    if (started.status === 202) {
      const runId = started.body.runId as string;
      // Each simulation tick must have finished before the proposal is read; a tick still running
      // after the old 3 s loop would use up the remaining ticks and leave the proposal as no-work.
      await waitForFeedbackBackground(`simulation drain tick ${runId} finished`,
        async () => (await request(app).get('/feedback-factory/drain/status').set(H)).body?.lastRun as { runId?: string; state?: string } | undefined,
        (last) => last?.runId === runId && last.state !== 'accepted' && last.state !== 'running');
    }
    proposal = (await request(app).get('/feedback-factory/consumer/promotion/proposal').set(H)).body as Record<string, unknown>;
  }
  const promote = await request(app).post('/feedback-factory/consumer/promote').set(HX).send({
    pin: opts.pin,
    approvedBatchBound: proposal.approvedBatchBound,
    evidenceHash: proposal.proposalSetHash,
    operatorDecisionId: opts.operatorDecisionId,
  });
  return { proposal, promote };
}
