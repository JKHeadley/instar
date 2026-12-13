// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2 integration tests for GET /local-verify/planned-gaps over the real HTTP pipeline
 * (supertest + createRoutes on a temp state dir). The gap record is written through the real
 * PlannedGapStore, the approval is a real message file in the agent message store, and the
 * deferral rows are real lines in the Local Verify audit log.
 *  - 200 with a live gap, its purpose, sizing fields, held-back PRs and daily minutes;
 *  - wiring: the route reads the real record and the real message store (no stub): a gap written
 *    after the routes were built appears, a wrong-sender approval is listed as ignored, and the
 *    booking session is read live from config.json through LiveConfig;
 *  - an unreadable record answers 200 with `recordError` set (visible, not silent);
 *  - an empty record answers 200 with empty lists.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { PlannedGapStore } from '../../src/localVerify/PlannedGapStore.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const MIN = 60_000;
const BOOKER = 'turns-session';
const MACHINE = 'm_peer1';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-planned-gaps-route.test.ts' }); });

function baseCtx(stateDir: string, monitoring: Record<string, unknown>, liveConfig: LiveConfig | null = null): RouteContext {
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0, monitoring } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, liveConfig,
    startTime: new Date(),
  } as never;
}

function app(ctx: RouteContext): express.Express {
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  return a;
}

function tmpState(): string {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvgaps-int-')));
  dirs.push(d);
  return d;
}

function writeMessage(stateDir: string, id: string, fromSession: string, body: string): void {
  const dir = path.join(stateDir, 'messages', 'store');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({
    schemaVersion: 1,
    message: { id, from: { agent: 'a', session: fromSession, machine: 'm_studio' }, to: { agent: 'a', session: 'x', machine: 'local' }, type: 'handoff', priority: 'high', subject: 'Booking', body, createdAt: new Date().toISOString() },
    delivery: { phase: 'delivered', transitions: [], attempts: 1 },
  }));
}

/** Book a live gap (started 5 minutes ago, 30 minutes long) through the real store. */
function bookLive(stateDir: string, id: string, msgId: string): { startAt: string; endAt: string; drainFrom: string } {
  const start = Math.floor((Date.now() - 5 * MIN) / 1000) * 1000;
  const store = new PlannedGapStore({ stateDir, resolveApproval: () => null, policy: () => ({ bookerSession: BOOKER }) });
  const r = store.book({
    id, machine: MACHINE, startAt: start, purpose: 'Fixture window', bookedBy: BOOKER, approvalMessageId: msgId,
    durationMinutes: 25, durationSource: 'declared: fixture owner', marginMinutes: 5,
  });
  if (!r.ok) throw new Error(`booking refused: ${r.reason}`);
  return { startAt: r.gap.startAt, endAt: r.gap.endAt, drainFrom: r.gap.drainFrom };
}

describe('GET /local-verify/planned-gaps', () => {
  it('returns 200 with a live gap, its purpose, sizing and the PRs it held back', async () => {
    const stateDir = tmpState();
    const a = app(baseCtx(stateDir, { localVerify: { plannedGaps: { bookerSession: BOOKER } } }));
    const w = bookLive(stateDir, 'PG-live', 'msg-live');
    writeMessage(stateDir, 'msg-live', BOOKER, `BOOK PG-live\non ${MACHINE} ${w.startAt} to ${w.endAt}, drain from ${w.drainFrom}`);
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.appendFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), JSON.stringify({ ts: new Date().toISOString(), event: 'planned-gap-deferred', gapId: 'PG-live', pr: 4245, head: 'a'.repeat(40) }) + '\n');

    const res = await request(a).get('/local-verify/planned-gaps');
    expect(res.status).toBe(200);
    expect(res.body.gaps).toHaveLength(1);
    expect(res.body.gaps[0]).toMatchObject({
      id: 'PG-live', machine: MACHINE, state: 'live', purpose: 'Fixture window', startAt: w.startAt, endAt: w.endAt,
      durationMinutes: 25, durationSource: 'declared: fixture owner', marginMinutes: 5, holdsMain: false, heldBackPrs: 1,
    });
    expect(res.body.heldBack).toEqual([expect.objectContaining({ gapId: 'PG-live', pr: 4245 })]);
    expect(res.body.heldBackTruncated).toBe(false);
    expect(res.body.ignored).toEqual([]);
    expect(res.body.daily[0]).toMatchObject({ machine: MACHINE, alarm: false });
  });

  it('wiring: reads the real record and message store, and the booking session live from config.json', async () => {
    const stateDir = tmpState();
    const configPath = path.join(stateDir, 'config.json');
    const writeConfig = (bookerSession: string) => fs.writeFileSync(configPath, JSON.stringify({ monitoring: { localVerify: { plannedGaps: { bookerSession } } } }, null, 2));
    writeConfig(BOOKER);
    const live = new LiveConfig(stateDir);
    // The startup config names no booking session: only the live file can make the gap bind.
    const a = app(baseCtx(stateDir, {}, live));
    // Written AFTER the routes were built: a stub or a cached copy would not see it.
    const w = bookLive(stateDir, 'PG-wired', 'msg-wired');
    writeMessage(stateDir, 'msg-wired', 'someone-else', `BOOK PG-wired\non ${MACHINE} ${w.startAt} to ${w.endAt}, drain from ${w.drainFrom}`);
    let res = await request(a).get('/local-verify/planned-gaps');
    expect(res.status).toBe(200);
    expect(res.body.gaps).toEqual([]);
    expect(res.body.ignored).toEqual([expect.objectContaining({ id: 'PG-wired', reason: 'approval-wrong-sender' })]);

    // The config file is read at each request: naming that sender as the booking session makes it bind.
    writeConfig('someone-else');
    live.forceRefresh();
    res = await request(a).get('/local-verify/planned-gaps');
    expect(res.body.gaps.map((g: { id: string }) => g.id)).toEqual(['PG-wired']);
  });

  it('with no booking session configured, a gap is listed as ignored, never as binding', async () => {
    const stateDir = tmpState();
    const a = app(baseCtx(stateDir, {}));
    const w = bookLive(stateDir, 'PG-unconfigured', 'msg-u');
    writeMessage(stateDir, 'msg-u', BOOKER, `BOOK PG-unconfigured\non ${MACHINE} ${w.startAt} to ${w.endAt}, drain from ${w.drainFrom}`);
    const res = await request(a).get('/local-verify/planned-gaps');
    expect(res.status).toBe(200);
    expect(res.body.gaps).toEqual([]);
    expect(res.body.ignored[0]).toMatchObject({ id: 'PG-unconfigured', reason: 'no-booking-session-configured' });
  });

  it('an empty record answers 200 with empty lists', async () => {
    const stateDir = tmpState();
    const res = await request(app(baseCtx(stateDir, {}))).get('/local-verify/planned-gaps');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ gaps: [], ignored: [], heldBack: [], heldBackTruncated: false, heldBackError: null, daily: [], recordError: null });
  });

  it('an unreadable record answers 200 with recordError, never a silent empty list', async () => {
    const stateDir = tmpState();
    const dir = path.join(stateDir, 'state', 'local-verify');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'planned-gaps.json'), '{not json');
    const res = await request(app(baseCtx(stateDir, { localVerify: { plannedGaps: { bookerSession: BOOKER } } }))).get('/local-verify/planned-gaps');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ gaps: [], recordError: 'file-malformed' });
  });

  it('daily rows cover each UTC day a gap overlaps', async () => {
    const stateDir = tmpState();
    const a = app(baseCtx(stateDir, { localVerify: { plannedGaps: { bookerSession: BOOKER } } }));
    // A gap crossing the next UTC midnight: 15 minutes before it to 15 minutes after.
    const midnight = Math.ceil((Date.now() + 2 * MIN) / 86_400_000) * 86_400_000;
    const start = midnight - 15 * MIN;
    const store = new PlannedGapStore({ stateDir, resolveApproval: () => null, policy: () => ({ bookerSession: BOOKER }) });
    const r = store.book({ id: 'PG-midnight', machine: MACHINE, startAt: start, purpose: 'Across midnight', bookedBy: BOOKER, approvalMessageId: 'msg-mid', durationMinutes: 30, durationSource: 'declared', marginMinutes: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    writeMessage(stateDir, 'msg-mid', BOOKER, `BOOK PG-midnight\non ${MACHINE} ${r.gap.startAt} to ${r.gap.endAt}, drain from ${r.gap.drainFrom}`);
    const res = await request(a).get('/local-verify/planned-gaps');
    expect(res.status).toBe(200);
    const days = (res.body.daily as Array<{ day: string; minutes: number }>).map((d) => [d.day, d.minutes]);
    expect(days).toEqual([
      [new Date(midnight - 1).toISOString().slice(0, 10), 15],
      [new Date(midnight).toISOString().slice(0, 10), 15],
    ]);
  });
});
