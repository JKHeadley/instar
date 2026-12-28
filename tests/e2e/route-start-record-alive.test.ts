/**
 * Feature-is-alive proof for the route-start record (CMT-2919): an AgentServer built on its production
 * path writes state/route-starts.log, and a request through the real HTTP stack appears in it as a start
 * and a finish, readable from the file alone, without asking the server.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { parseRouteStartRecord, ROUTE_START_FILE } from '../../src/monitoring/RouteStartRecord.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const servers: AgentServer[] = [];
const dirs: string[] = [];
afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/route-start-record-alive.test.ts' });
});

async function boot(extra: Record<string, unknown> = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'rsr-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  const config = {
    projectName: 'rsr-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, ...extra,
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir) });
  servers.push(server);
  return { server, file: path.join(stateDir, 'state', ROUTE_START_FILE) };
}

/** The record writes in the background (never on the request path), so read once the line has landed. */
async function readWhen(file: string, ok: (text: string) => boolean): Promise<string> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (ok(text) || Date.now() > deadline) return text;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('route-start record — production wiring', () => {
  it('records a real request start and finish in a file read without the server', async () => {
    const { server, file } = await boot();
    await request(server.getApp()).get('/health?x=secret-value').expect(200);
    const firstText = await readWhen(file, (t) => /^F /m.test(t));
    const { events, unfinished } = parseRouteStartRecord(firstText);
    const start = events.find((e) => e.kind === 'S' && e.detail === 'GET /health');
    expect(start).toBeDefined();
    expect(events.find((e) => e.kind === 'F' && e.request === start!.request)?.detail).toMatch(/^200 \d+$/);
    expect(unfinished.some((e) => e.request === start!.request)).toBe(false);
    expect(firstText).not.toContain('secret-value');
    // Mounted before auth: a refused request is recorded too, by the template from the server's own
    // route table; a capability page's credential never is; and a path no route serves is ':unknown'.
    await request(server.getApp()).get('/jobs').expect(401);
    await request(server.getApp()).get('/secrets/drop/plain-words-credential');
    await request(server.getApp()).get('/my-private-project-name');
    const after = await readWhen(file, (t) => t.includes(':unknown'));
    expect(parseRouteStartRecord(after).events.some((e) => e.kind === 'S' && e.detail === 'GET /jobs')).toBe(true);
    expect(after).toContain('GET /secrets/drop/:x');
    expect(after).not.toContain('plain-words-credential');
    expect(after).toContain('GET :unknown');
    expect(after).not.toContain('my-private-project-name');
  });

  it('sums how long the app routes took, for the agent key only, and keeps the sum over a stop', async () => {
    const { server, file } = await boot();
    const app = server.getApp();
    const key = (t: request.Test) => t.set('Authorization', 'Bearer e2e-token');
    await key(request(app).get('/sessions?note=made-up-query')).expect(200);
    await key(request(app).get('/sessions'));
    await request(app).get('/mobile/made-up-name').set('X-Instar-Device', 'made-up-device');
    await request(app).get('/health');
    await request(app).get('/monitoring/app-waits').expect(401);
    const answer = await key(request(app).get('/monitoring/app-waits'));
    expect(answer.status).toBe(200);
    const { body } = answer;
    const row = (route: string) => body.waits.find((w: { route: string }) => w.route === route);
    expect(row('GET /sessions')).toMatchObject({ caller: 'agent', count: 2, hungUp: 0 });
    expect(row('GET /sessions').longestMs).toBeGreaterThanOrEqual(row('GET /sessions').medianMs);
    // A header alone names nobody, and a path no route serves is "other".
    expect(row('GET other')).toMatchObject({ caller: 'unknown', count: 1 });
    expect(body.waits).toHaveLength(2);
    await server.stop();
    const dir = path.join(path.dirname(file), 'app-waits');
    const kept = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
    expect(kept).toContain('GET /sessions|agent');
    expect(kept).not.toContain('made-up');
  });

  it('the started server packs a large JSON answer for a caller that accepts it, and the timing still sees it end', async () => {
    const { server, file } = await boot();
    const ask = (encoding: string) => request(server.getApp()).get('/capabilities').set('Authorization', 'Bearer e2e-token').set('Accept-Encoding', encoding);
    const packed = await ask('gzip').expect(200);
    const plain = await ask('identity').expect(200);
    expect(packed.headers['content-encoding']).toBe('gzip');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(Number(packed.headers['content-length'])).toBeLessThan(Number(plain.headers['content-length']) / 2);
    expect(Object.keys(packed.body)).toEqual(Object.keys(plain.body));
    const { events } = parseRouteStartRecord(await readWhen(file, (t) => (t.match(/^F /gm) ?? []).length >= 2));
    const starts = events.filter((e) => e.kind === 'S' && e.detail === 'GET /capabilities');
    expect(starts).toHaveLength(2);
    for (const s of starts) expect(events.find((e) => e.kind === 'F' && e.request === s.request)?.detail).toMatch(/^200 \d+$/);
  });

  it('is off when monitoring.routeStartRecord is false', async () => {
    const { server, file } = await boot({ monitoring: { routeStartRecord: false } });
    await request(server.getApp()).get('/health').expect(200);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fs.existsSync(file)).toBe(false);
  });

  it('a stalled state disk cannot stall the server: requests keep answering and the report does no synchronous file I/O (Identity hold 8c3aa6b8)', async () => {
    const { server, file } = await boot();
    await request(server.getApp()).get('/health').expect(200);
    await readWhen(file, (t) => /^F /m.test(t));
    // The production record, with the production callbacks AgentServer gave it.
    const record = (server as unknown as { routeStartRecord: Record<string, unknown> }).routeStartRecord;
    expect(record).toBeTruthy();
    // From here every write to the state file hangs, as on a stalled disk; the stall is reported at once.
    const held: Array<(err: NodeJS.ErrnoException | null, n: number) => void> = [];
    const realFs = record.fs as Record<string, unknown>;
    record.fs = { ...realFs, write: (_fd: number, _b: Buffer, _o: number, _l: number, _p: number, cb: (err: NodeJS.ErrnoException | null, n: number) => void) => { held.push(cb); } };
    record.stallReportMs = 0;
    // Give the reporter a state folder, as src/commands/server.ts does in production, so report()
    // WOULD write degradations.json here: the checks below then fail if the record used report().
    const stateDir = path.dirname(path.dirname(file));
    DegradationReporter.getInstance().configure({ stateDir, agentName: 'rsr-e2e', instarVersion: '0.0.0' });
    const writeSpy = vi.spyOn(fs, 'writeFileSync');
    const appendSpy = vi.spyOn(fs, 'appendFileSync');
    const warnSpy = vi.spyOn(console, 'warn');
    const errorSpy = vi.spyOn(console, 'error');
    const before = DegradationReporter.getInstance().getEvents().filter((e) => e.feature === 'RouteStartRecord').length;
    try {
      const t0 = Date.now();
      const answers = await Promise.all(Array.from({ length: 40 }, () => request(server.getApp()).get('/health')));
      expect(answers.every((r) => r.status === 200)).toBe(true);
      expect(Date.now() - t0).toBeLessThan(10_000);
      expect(held.length).toBeLessThanOrEqual(2);
      // Reported once, in memory, served by /health/degradations.
      const events = DegradationReporter.getInstance().getEvents().filter((e) => e.feature === 'RouteStartRecord');
      expect(events.length).toBe(before + 1);
      expect(events[events.length - 1].reason).toMatch(/outstanding/);
      // The disk then fails the stuck writes: the record turns off, again with no synchronous I/O.
      for (const cb of held.splice(0)) cb(Object.assign(new Error('EIO: i/o error, write'), { code: 'EIO' }), 0);
      expect(record.state).toBe('off');
      expect(DegradationReporter.getInstance().getEvents().filter((e) => e.feature === 'RouteStartRecord').length).toBe(before + 2);
      const touched = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter((c) => /degradations\.json|restart-pending/.test(String(c[0])) && String(c[1]).includes('RouteStartRecord'));
      expect(touched(writeSpy)).toHaveLength(0);
      expect(touched(appendSpy)).toHaveLength(0);
      const said = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter((c) => c.some((a) => String(a).includes('RouteStartRecord')));
      expect(said(warnSpy)).toHaveLength(0);
      expect(said(errorSpy)).toHaveLength(0);
      // Requests still answer once the record is off.
      await request(server.getApp()).get('/health').expect(200);
    } finally {
      writeSpy.mockRestore(); appendSpy.mockRestore(); warnSpy.mockRestore(); errorSpy.mockRestore();
      DegradationReporter.resetForTesting();
    }
    // Nothing about the record reached the reporter's file either.
    const persisted = path.join(stateDir, 'degradations.json');
    expect(fs.existsSync(persisted) ? fs.readFileSync(persisted, 'utf8') : '').not.toContain('RouteStartRecord');
  });
});
