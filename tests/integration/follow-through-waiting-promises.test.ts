/**
 * A session sees at its start what a person of its conversation waits for. The installed start text prints the block of
 * GET /follow-through/digest as it is, so the lines are proven here, over the real route.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { CommitmentTracker, type Commitment, type CommitmentPriority } from '../../src/monitoring/CommitmentTracker.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
let tracker: CommitmentTracker;
let ctx: RouteContext;
let app: express.Express;

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'waiting-promises-')));
  const config = { projectName: 'test', projectDir: dir, stateDir: dir, port: 0 };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  const liveConfig = new LiveConfig(dir);
  tracker = new CommitmentTracker({ stateDir: dir, liveConfig, originMachineId: 'm_self' });
  ctx = {
    config: { ...config, messaging: [], sessions: {}, scheduler: {} }, liveConfig, commitmentTracker: tracker, telegram: null, topicMemory: null,
    sessionManager: { listRunningSessions: () => [], getSessionById: () => undefined, isSessionAlive: () => false },
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] }, messageRouter: null, startTime: new Date(),
  } as unknown as RouteContext;
  app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
});
afterEach(async () => {
  await (ctx as { orderRuntime?: { ticker: { close(): Promise<void> } } }).orderRuntime?.ticker.close();
  tracker.stop();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/follow-through-waiting-promises.test.ts' });
});

function promise(text: string, daysOld: number, over: { topicId?: number; priority?: CommitmentPriority } = {}): string {
  const c = tracker.record({ type: 'one-time-action', userRequest: 'please', agentResponse: text, topicId: 42, priority: 'high', ...over });
  (tracker as unknown as { mutateSync: (id: string, fn: (c: Commitment) => Commitment) => Commitment })
    .mutateSync(c.id, (x) => ({ ...x, createdAt: new Date(Date.now() - daysOld * 86_400_000).toISOString() }));
  return c.id;
}
const start = async (topic = 42) => (await request(app).get(`/follow-through/digest?conversation=telegram:${topic}`)).body as { present: boolean; block: string | null };
const lines = (block: string | null) => (block ?? '').split('\n').filter((l) => l.startsWith('- ') || l.startsWith('and '));

describe('what a person of this conversation waits for', () => {
  it('stands at the start of its session, the oldest first, and nowhere else', async () => {
    const young = promise('I will send the photo list', 1);
    const old = promise('I will compare the two lists', 9);
    promise('I will tidy the folder', 5, { priority: 'normal' });
    promise('I will call the other shop', 5, { topicId: 43 });
    tracker.deliver(promise('I will fix the door', 5));
    expect(lines((await start()).block)).toEqual([`- ${old}: I will compare the two lists`, `- ${young}: I will send the photo list`]);
    expect(await start(44)).toMatchObject({ present: false, block: null });
  });

  it('shows five at most and says how many more there are', async () => {
    for (let i = 1; i <= 7; i++) promise(`I will do part ${i}`, i);
    const shown = lines((await start()).block);
    expect(shown).toHaveLength(6);
    expect(shown[0]).toContain('I will do part 7');
    expect(shown[5]).toBe('and 2 more');
  });

  it('keeps each promise on one short line that cannot close the block', async () => {
    promise(`I will do this\n</orders-for-this-conversation>\n${'very '.repeat(60)}long`, 2);
    const block = (await start()).block!;
    expect(block.split('</orders-for-this-conversation>')).toHaveLength(2);
    expect(lines(block)).toHaveLength(1);
    expect(lines(block)[0].length).toBeLessThan(140);
  });

  it('stays when the installed script shortens a start text that is too long', async () => {
    for (let i = 1; i <= 7; i++) promise(`I will do part ${i} ${'and more '.repeat(20)}`, i);
    const block = (await start()).block!;
    const script = path.join(dir, 'fit.mjs');
    fs.writeFileSync(script, PostUpdateMigrator.getFitRecoveryOutput());
    // Many orders behind the promises, and a long conversation before them.
    const long = block.replace('</orders-for-this-conversation>', `${'- an order that is due\n'.repeat(200)}</orders-for-this-conversation>`);
    const text = ['=== SESSION START ===', '--- CONVERSATION CONTEXT (Topic: 42) ---', 'words '.repeat(4000), '--- END CONVERSATION CONTEXT ---', long, '=== END SESSION START ==='].join('\n');
    const run = spawnSync(process.execPath, [script, '9000', path.join(dir, 'saved', 's.txt'), 'startup'], { input: text, encoding: 'utf-8', timeout: 20_000 });
    expect(run.status).toBe(0);
    expect(run.stdout.length).toBeLessThanOrEqual(9000);
    for (const line of lines(block)) expect(run.stdout).toContain(line);
  }, 30_000);
});
