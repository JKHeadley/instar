import { afterEach, describe, expect, it } from 'vitest';
import { workedMs } from '../helpers/elapsedBound.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  RouteStartRecord,
  RouteTemplateIndex,
  buildRouteTemplateIndex,
  parseRouteStartRecord,
  routePattern,
  ROUTE_START_FILE,
  UNKNOWN_ROUTE,
  type RouteStartFs,
} from '../../src/monitoring/RouteStartRecord.js';

const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rsr-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/route-start-record.test.ts' }); });

/** A route table like the server's: literal routes, parameters, a nested router, static files, a wildcard. */
function sampleIndex(): RouteTemplateIndex {
  const app = express();
  const routes = express.Router();
  routes.get('/health', (_q, r) => r.end());
  routes.get('/sessions', (_q, r) => r.end());
  routes.get('/sessions/:name/output', (_q, r) => r.end());
  routes.post('/commitments/:id/deliver', (_q, r) => r.end());
  routes.get('/secrets/drop/:token', (_q, r) => r.end());
  routes.get('/x/:id(\\d+)/y', (_q, r) => r.end());
  app.use((_q, _r, n) => n()); // a plain middleware at root: contributes nothing
  app.use('/dashboard', express.static(os.tmpdir())); // static files: '/dashboard/*'
  app.use(routes);
  const nested = express.Router();
  nested.get('/member-loss/prepare', (_q, r) => r.end());
  app.use('/internal/conversation-graph', nested);
  app.get('/files/*', (_q, r) => r.end());
  return buildRouteTemplateIndex(app as unknown as Parameters<typeof buildRouteTemplateIndex>[0]);
}

describe('route-start record: only static templates from the route table (Identity hold 62ae0d55)', () => {
  const index = sampleIndex();

  it('names a registered route by its template, never by the value in the path', () => {
    expect(routePattern('get', '/sessions/123/output', [], index)).toBe('GET /sessions/:name/output');
    expect(routePattern('POST', '/commitments/0b4b6f2e-1c1d-4c5a-9a3e-7d2b9e1f0a11/deliver', [], index)).toBe('POST /commitments/:id/deliver');
    expect(routePattern('GET', '/health/', [], index)).toBe('GET /health');
    expect(routePattern('GET', '/internal/conversation-graph/member-loss/prepare', [], index)).toBe('GET /internal/conversation-graph/member-loss/prepare');
    expect(routePattern('GET', '/dashboard/index.html', [], index)).toBe('GET /dashboard/*');
    expect(routePattern('GET', '/files/a/b/c.txt', [], index)).toBe('GET /files/*');
    expect(routePattern('GET', '/x/42/y', [], index)).toBe('GET /x/:id(\\d+)/y');
  });

  it('word-like parameter values are never recorded: a value that reads as words still becomes the template', () => {
    // A session someone named with plain words, and a value that equals another route's literal.
    expect(routePattern('GET', '/sessions/quarterly-board-review/output', [], index)).toBe('GET /sessions/:name/output');
    expect(routePattern('GET', '/sessions/health/output', [], index)).toBe('GET /sessions/:name/output');
    expect(routePattern('POST', '/commitments/please-call-mom/deliver', [], index)).toBe('POST /commitments/:id/deliver');
  });

  it('an unknown path is the redacted fallback, with nothing from the path', () => {
    for (const p of ['/my-private-project-name', '/sessions/a/b/c/d', '/users/someone@example.com', '/.env', '/']) {
      const out = routePattern('GET', p, [], index);
      expect(out).toBe(`GET ${UNKNOWN_ROUTE}`);
    }
    // No route table at all: everything is unknown.
    expect(routePattern('GET', '/health', [], null)).toBe(`GET ${UNKNOWN_ROUTE}`);
  });

  it('a capability path writes only its prefix, without matching or reading the credential', () => {
    const prefixes = ['/mcp/approve/', '/secrets/drop/', '/view/'];
    expect(routePattern('GET', '/secrets/drop/plain-words-token', prefixes, index)).toBe('GET /secrets/drop/:x');
    expect(routePattern('GET', '/mcp/approve/aeiffowciumk_asiftqxonyv', prefixes, index)).toBe('GET /mcp/approve/:x');
    expect(routePattern('POST', '/MCP/Approve/ok-fine/decide?x=1', prefixes, index)).toBe('POST /mcp/approve/:x');
    expect(routePattern('GET', '/view/meeting-notes', prefixes, index)).toBe('GET /view/:x');
  });

  it('the query is never read', () => {
    expect(routePattern('GET', '/sessions?scope=pool&token=abc', [], index)).toBe('GET /sessions');
    expect(routePattern('GET', '/unknown?secret=value', [], index)).toBe(`GET ${UNKNOWN_ROUTE}`);
  });

  it('only accepts templates it can read as plain text; anything else stays unknown', () => {
    const idx = new RouteTemplateIndex();
    expect(idx.add('/a/:b?')).toBe(false); // optional parameter
    expect(idx.add('/a/*/b')).toBe(false); // wildcard not at the end
    expect(idx.add('/a/b:c')).toBe(false); // mid-segment parameter
    expect(idx.add('relative')).toBe(false);
    expect(idx.add('/ok/:id')).toBe(true);
    expect(idx.size).toBe(1);
    expect(routePattern('GET', '/a/x', [], idx)).toBe(`GET ${UNKNOWN_ROUTE}`);
  });
});

describe('route-start record: the file', () => {
  it('writes a fixed-size file of start and finish lines a reader outside the server can pair', async () => {
    const dir = tmp();
    let t = Date.parse('2026-12-07T20:00:00Z');
    const rec = new RouteStartRecord({ dir, slots: 8, slotBytes: 120, now: () => (t += 1000), pid: 4242, routeIndex: () => sampleIndex() });
    const a = rec.start('GET', '/sessions?scope=pool');
    rec.start('POST', '/commitments/abc/deliver');
    rec.finish(a, 200, 12.4);
    await rec.idle();
    const file = path.join(dir, ROUTE_START_FILE);
    expect(fs.statSync(file).size).toBe(8 * 120); // every write is in place
    // Blank-filled, not NUL-filled: grep and cat read the file as text.
    expect(fs.readFileSync(file).includes(0)).toBe(false);
    const { events, unfinished } = parseRouteStartRecord(fs.readFileSync(file, 'utf8'));
    expect(events.map((e) => `${e.kind} ${e.request} ${e.detail}`)).toEqual(['S 1 GET /sessions', 'S 2 POST /commitments/:id/deliver', 'F 1 200 12']);
    expect(unfinished.map((e) => e.detail)).toEqual(['POST /commitments/:id/deliver']); // the one a stall would name
    expect(events[0]).toMatchObject({ pid: 4242, at: '2026-12-07T20:00:01.000Z' });
    rec.close();
  });

  it('wraps in place, keeping the newest events, and records a client that went away as closed', async () => {
    const dir = tmp();
    const rec = new RouteStartRecord({ dir, slots: 4, slotBytes: 100 });
    const ids = [1, 2, 3].map((n) => rec.start('GET', `/r${n}`));
    rec.finish(ids[2], 'closed', 5);
    rec.start('GET', '/r4');
    rec.start('GET', '/r5');
    await rec.idle();
    const { events } = parseRouteStartRecord(fs.readFileSync(path.join(dir, ROUTE_START_FILE), 'utf8'));
    expect(events.map((e) => e.event)).toEqual([3, 4, 5, 6]);
    expect(events.find((e) => e.kind === 'F')?.detail).toBe('closed 5');
    expect(fs.statSync(path.join(dir, ROUTE_START_FILE)).size).toBe(400);
    rec.close();
  });

  it("keeps the previous process's record as .prev at boot", async () => {
    const dir = tmp();
    const first = new RouteStartRecord({ dir, slots: 4, slotBytes: 100, pid: 1 });
    first.start('GET', '/stalled-here');
    await first.idle();
    first.close();
    const second = new RouteStartRecord({ dir, slots: 4, slotBytes: 100, pid: 2 });
    await second.idle();
    const prev = parseRouteStartRecord(fs.readFileSync(path.join(dir, `${ROUTE_START_FILE}.prev`), 'utf8'));
    expect(prev.unfinished.map((e) => `${e.pid} ${e.detail}`)).toEqual([`1 GET ${UNKNOWN_ROUTE}`]);
    expect(parseRouteStartRecord(fs.readFileSync(path.join(dir, ROUTE_START_FILE), 'utf8')).events).toEqual([]);
    second.close();
  });

  it('keeps every line inside its slot: an overlong line is cut and still ends its slot', async () => {
    const dir = tmp();
    const idx = new RouteTemplateIndex();
    idx.add(`/${'abc/'.repeat(25)}end`);
    const rec = new RouteStartRecord({ dir, slots: 4, slotBytes: 64, routeIndex: () => idx });
    rec.start('GET', `/${'abc/'.repeat(25)}end`);
    rec.start('GET', '/next');
    await rec.idle();
    const buf = fs.readFileSync(path.join(dir, ROUTE_START_FILE));
    expect(buf.length).toBe(256);
    expect(buf[63]).toBe(0x0a);
    const { events } = parseRouteStartRecord(buf.toString('latin1'));
    expect(events.map((e) => e.detail.slice(0, 12))).toEqual(['GET /abc/abc', `GET ${UNKNOWN_ROUTE}`]);
    rec.close();
  });
});

/** An fs whose writes are held until released, or answered with chosen byte counts. */
function controllableFs(opts: { stall?: boolean; shortBy?: number; zeroAfter?: number } = {}) {
  const held: Array<() => void> = [];
  let writes = 0;
  let maxOutstanding = 0;
  let outstanding = 0;
  const bytes: Array<{ position: number; length: number }> = [];
  const fsImpl: RouteStartFs = {
    mkdir: ((_p: unknown, _o: unknown, cb: (e: null) => void) => cb(null)) as unknown as RouteStartFs['mkdir'],
    rename: ((_a: unknown, _b: unknown, cb: (e: NodeJS.ErrnoException | null) => void) => cb(Object.assign(new Error('none'), { code: 'ENOENT' }))) as unknown as RouteStartFs['rename'],
    open: ((_p: unknown, _f: unknown, _m: unknown, cb: (e: null, fd: number) => void) => cb(null, 7)) as unknown as RouteStartFs['open'],
    close: ((_fd: unknown, cb: () => void) => cb()) as unknown as RouteStartFs['close'],
    write: (_fd, _buf, _offset, length, position, cb) => {
      writes++;
      outstanding++;
      maxOutstanding = Math.max(maxOutstanding, outstanding);
      const answer = () => {
        outstanding--;
        if (opts.zeroAfter !== undefined && writes > opts.zeroAfter) return cb(null, 0);
        const n = opts.shortBy && length > opts.shortBy ? length - opts.shortBy : length;
        bytes.push({ position, length: n });
        cb(null, n);
      };
      if (opts.stall) held.push(answer); else queueMicrotask(answer);
    },
  };
  return { fsImpl, held, bytes, get writes() { return writes; }, get maxOutstanding() { return maxOutstanding; } };
}

describe('route-start record: a stalled state file can never stall the server (Identity hold 62ae0d55)', () => {
  it('never blocks the request path: with every write stuck, ten thousand requests still return at once', async () => {
    const ctl = controllableFs({ stall: true });
    const stalls: number[] = [];
    let clock = 0;
    const rec = new RouteStartRecord({ dir: '/nowhere', slots: 16, slotBytes: 80, fs: ctl.fsImpl, maxInFlight: 2, monotonic: () => clock, stallReportMs: 5_000, onStall: (i) => stalls.push(i.outstandingMs) });
    await Promise.resolve();
    // The boot pre-fill goes alone: a line issued beside it could be blanked by it.
    rec.start('GET', '/early');
    expect(ctl.writes).toBe(1);
    expect(ctl.held).toHaveLength(1);
    ctl.held.shift()!(); // the pre-fill completes; the early line and one more go out
    const elapsed = workedMs(() => {
      for (let i = 0; i < 10_000; i++) { const id = rec.start('GET', '/sessions'); rec.finish(id, 200, 1); clock += 1; }
    });
    // The main thread did no file I/O: after the pre-fill only two lines were ever issued.
    expect(ctl.writes).toBe(3);
    expect(ctl.maxOutstanding).toBeLessThanOrEqual(2);
    expect(rec.stats.inFlight).toBe(2);
    expect(rec.stats.queued).toBeLessThanOrEqual(16); // bounded: at most one ring's worth waits
    expect(rec.stats.dropped).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(2_000);
    // The event loop is still free: a timer scheduled now still runs.
    await new Promise((resolve) => setImmediate(resolve));
    // The stuck write is reported once, not per request.
    expect(stalls).toHaveLength(1);
    expect(stalls[0]).toBeGreaterThanOrEqual(5_000);
    // Once the disk answers, the queue drains without loss of order.
    while (ctl.held.length) ctl.held.shift()!();
    await new Promise((resolve) => setImmediate(resolve));
    rec.close();
  });

  it('continues a short write from where it stopped, until the whole slot is written', async () => {
    const ctl = controllableFs({ shortBy: 30 });
    const rec = new RouteStartRecord({ dir: '/nowhere', slots: 4, slotBytes: 100, fs: ctl.fsImpl });
    rec.start('GET', '/a');
    await rec.idle();
    // The pre-fill (400 bytes) and the one line (100 bytes) each needed several writes; together they cover every byte.
    const covered = new Set<number>();
    for (const { position, length } of ctl.bytes) for (let b = position; b < position + length; b++) covered.add(b);
    for (let b = 0; b < 400; b++) expect(covered.has(b)).toBe(true);
    expect(ctl.writes).toBeGreaterThan(2);
    expect(rec.enabled).toBe(true);
    rec.close();
  });

  it('a write that reports zero bytes turns the record off once, never throwing into a request', async () => {
    const ctl = controllableFs({ zeroAfter: 1 });
    const failures: unknown[] = [];
    const rec = new RouteStartRecord({ dir: '/nowhere', slots: 4, slotBytes: 100, fs: ctl.fsImpl, onFailure: (e) => failures.push(e) });
    rec.start('GET', '/a');
    await rec.idle();
    expect(rec.enabled).toBe(false);
    expect(failures).toHaveLength(1);
    expect(rec.start('GET', '/b')).toBe(0);
    expect(() => rec.finish(1, 200, 1)).not.toThrow();
  });

  it('a folder that cannot be made turns the record off once; a throwing reporter does not escape', async () => {
    const blocked = path.join(tmp(), 'not-a-dir');
    fs.writeFileSync(blocked, 'file, not a folder');
    const failures: unknown[] = [];
    const bad = new RouteStartRecord({ dir: path.join(blocked, 'state'), onFailure: (e) => failures.push(e) });
    await bad.idle();
    expect(bad.enabled).toBe(false);
    expect(failures).toHaveLength(1);
    const throwing = new RouteStartRecord({ dir: path.join(blocked, 'state'), onFailure: () => { throw new Error('reporter down'); } });
    await throwing.idle();
    expect(throwing.enabled).toBe(false);
  });

  it('close() during the boot open: idle() waits for the open to settle, then the late file is closed unwritten', async () => {
    // Shutdown awaits idle() before the caller removes the state folder (run 933deec0: rmdir
    // ENOTEMPTY when the open landed inside the removal). Closing alone is not settled.
    const ctl = controllableFs();
    const pendingOpen: Array<() => void> = [];
    const closed: number[] = [];
    const fsImpl: RouteStartFs = {
      ...ctl.fsImpl,
      open: ((_p: unknown, _f: unknown, _m: unknown, cb: (e: null, fd: number) => void) => { pendingOpen.push(() => cb(null, 9)); }) as unknown as RouteStartFs['open'],
      close: ((fd: number, cb: () => void) => { closed.push(fd); cb(); }) as unknown as RouteStartFs['close'],
    };
    const rec = new RouteStartRecord({ dir: '/nowhere', slots: 4, slotBytes: 100, fs: fsImpl });
    expect(pendingOpen).toHaveLength(1); // mkdir and rename answered; the open is outstanding
    rec.close();
    let settled = false;
    const idle = rec.idle().then(() => { settled = true; });
    await new Promise((resolve) => setImmediate(resolve));
    expect(settled).toBe(false);
    pendingOpen.shift()!();
    await idle;
    expect(settled).toBe(true);
    expect(closed).toEqual([9]);
    expect(ctl.writes).toBe(0); // no pre-fill after close
  });

  it('a route table that throws gives the redacted fallback, never a value', async () => {
    const dir = tmp();
    const rec = new RouteStartRecord({ dir, slots: 4, slotBytes: 100, routeIndex: () => { throw new Error('table unreadable'); } });
    rec.start('GET', '/sessions/secret-name/output');
    await rec.idle();
    const text = fs.readFileSync(path.join(dir, ROUTE_START_FILE), 'utf8');
    expect(text).toContain(`GET ${UNKNOWN_ROUTE}`);
    expect(text).not.toContain('secret-name');
    rec.close();
  });
});
