/**
 * Giving up a promise over the real routes: the named message is found in the memory of the conversation (it is older
 * than what the adapter holds), and the waiting sentence stands in the list a session of that conversation gets.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { CommitmentTracker, type Commitment } from '../../src/monitoring/CommitmentTracker.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OWNER = 555;
const TOPIC = 42;
const NOTE = 'The comparison of the two lists does not come: the second list was deleted.';
let dir: string;
let tracker: CommitmentTracker;
let memory: TopicMemory;
let ctx: RouteContext;
let app: express.Express;

beforeEach(async () => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'giving-up-routes-')));
  const config = { projectName: 'test', projectDir: dir, stateDir: dir, port: 0, developmentAgent: true, commitments: { promiseReview: { closureDryRun: false, noteDryRun: false } } };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  const liveConfig = new LiveConfig(dir);
  tracker = new CommitmentTracker({ stateDir: dir, liveConfig, originMachineId: 'm_self' });
  memory = new TopicMemory(dir);
  await memory.open();
  ctx = {
    config: { ...config, messaging: [], sessions: {}, scheduler: {} }, liveConfig, commitmentTracker: tracker, topicMemory: memory,
    telegram: { getCachedTopicTail: () => null, getVerifiedOwner: () => OWNER },
    sessionManager: { listRunningSessions: () => [], getSessionById: () => undefined, isSessionAlive: () => false },
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] }, messageRouter: null, startTime: new Date(),
  } as unknown as RouteContext;
  app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
});
afterEach(async () => {
  await (ctx as { orderRuntime?: { ticker: { close(): Promise<void> } } }).orderRuntime?.ticker.close();
  memory.close(); tracker.stop();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/promise-review-giving-up-routes.test.ts' });
});

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const said = (messageId: number, by: number | 'agent', text: string, days: number, forwarded: boolean | null = false) => memory.insertMessage({
  messageId, topicId: TOPIC, text, fromUser: by !== 'agent', timestamp: ago(days), sessionName: by === 'agent' ? 'work' : null, forwarded: forwarded ?? undefined,
  ...(by === 'agent' ? {} : { telegramUserId: by }),
});
function promise(): string {
  const c = tracker.record({ type: 'one-time-action', userRequest: 'compare the two lists', agentResponse: `I will compare list ${Math.random()}`, topicId: TOPIC });
  (tracker as unknown as { mutateSync: (id: string, fn: (c: Commitment) => Commitment) => Commitment })
    .mutateSync(c.id, (x) => ({ ...x, createdAt: ago(5), priority: 'normal', prioritySetAt: ago(2) }));
  return c.id;
}
let runs = 0;
const giveUp = async (id: string, over: Record<string, unknown>) => (await request(app).post('/commitments/review/apply')
  .send({ runId: `r${++runs}`, decisions: [{ id, action: 'archive', kind: 'obsolete', reason: 'nobody needs this list any more', ...over }] })).body.results[0];
const list = async () => (await request(app).get(`/follow-through/digest?conversation=telegram:${TOPIC}`)).body as { present: boolean; block: string | null };

describe('giving up a promise over the routes', () => {
  it('shows the one sentence in the list of its conversation until a message carried it', async () => {
    said(7, 'agent', 'I will compare the two lists', 5);
    const id = promise();
    expect((await list()).present).toBe(false);
    expect(await giveUp(id, { origin: 'told', originMessage: '7', note: NOTE })).toMatchObject({ outcome: 'refused', refusal: 'waits-for-the-note' });
    expect((await list()).block).toContain(`<say-in-your-next-note promise="${id}">`);
    expect((await list()).block).toContain(NOTE);
    expect((await request(app).get('/follow-through/digest?conversation=telegram:43')).body.present).toBe(false);
    said(8, 'agent', `Today the shop page went live. ${NOTE}`, -0.001);
    expect(await giveUp(id, { evidence: 'the note carried the sentence', evidenceRef: { kind: 'message', ref: '8' } })).toMatchObject({ outcome: 'applied' });
    expect(tracker.get(id)!.status).toBe('withdrawn');
    expect((await list()).present).toBe(false);
  });

  it("takes only the owner's own word for a promise they asked for", async () => {
    said(7, OWNER, 'please compare the two lists', 6);
    const id = promise();
    expect(await giveUp(id, { origin: 'asked', originMessage: '7' })).toMatchObject({ refusal: 'request-needs-proof-or-word' });
    said(8, 777, 'forget the lists', 1);
    said(9, OWNER, 'forget the lists', 1, true); // forwarded: somebody else's words
    said(11, OWNER, 'forget the lists', 1, null); // not known whose phone: a team member's app message looks like this
    said(10, OWNER, 'forget the lists', 1);
    const word = (ref: string) => giveUp(id, { evidence: 'they said it is not needed', evidenceRef: { kind: 'message', ref } });
    expect((await word('8')).outcome).toBe('refused');
    expect((await word('9')).outcome).toBe('refused');
    expect((await word('11')).outcome).toBe('refused');
    expect((await word('10')).outcome).toBe('applied');
  });
});
