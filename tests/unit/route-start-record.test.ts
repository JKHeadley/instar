import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RouteStartRecord, parseRouteStartRecord, routePattern, ROUTE_START_FILE } from '../../src/monitoring/RouteStartRecord.js';

const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rsr-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/route-start-record.test.ts' }); });

describe('route-start record (CMT-2919)', () => {
  it('names the route, never a value: ids, tokens, emails and the query are collapsed', () => {
    expect(routePattern('get', '/sessions/123/output?lines=50')).toBe('GET /sessions/:n/output');
    expect(routePattern('POST', '/commitments/0b4b6f2e-1c1d-4c5a-9a3e-7d2b9e1f0a11/deliver')).toBe('POST /commitments/:x/deliver');
    expect(routePattern('GET', '/secrets/drop/ab12CD34ef56GH78ij90KL12mn34')).toBe('GET /secrets/drop/:x');
    expect(routePattern('GET', '/view/deadbeefcafe1234')).toBe('GET /view/:x');
    expect(routePattern('GET', '/pair/xkcdqw')).toBe('GET /pair/:x');
    expect(routePattern('GET', '/users/someone@example.com')).toBe('GET /users/:x');
    expect(routePattern('GET', '/conversation-graph/member-loss/prepare')).toBe('GET /conversation-graph/member-loss/prepare');
    expect(routePattern('GET', '/chief-of-staff')).toBe('GET /chief-of-staff');
    expect(routePattern('GET', '/a2a/v1/notifications')).toBe('GET /a2a/v1/notifications');
    expect(routePattern('GET', '/dashboard/index.html')).toBe('GET /dashboard/index.html');
    expect(routePattern('GET', '/health/')).toBe('GET /health');
    expect(routePattern('GET', '/')).toBe('GET /');
    expect(routePattern('GET', '/_assets/app.css')).toBe('GET /_assets/app.css');
    expect(routePattern('GET', '/.well-known/e2e-results')).toBe('GET /.well-known/e2e-results');
  });

  it('never writes anything after a capability prefix, even a value that looks like words', () => {
    const prefixes = ['/mcp/approve/', '/secrets/drop/', '/view/'];
    // The MCP approval page's credential is randomBytes(18) base64url: 24 characters, sometimes word-like.
    expect(routePattern('GET', '/mcp/approve/aeiffowciumk_asiftqxonyv', prefixes)).toBe('GET /mcp/approve/:x');
    expect(routePattern('POST', '/MCP/Approve/ok-fine/decide?x=1', prefixes)).toBe('POST /mcp/approve/:x');
    expect(routePattern('GET', '/view/meeting-notes', prefixes)).toBe('GET /view/:x');
    expect(routePattern('GET', '/views', prefixes)).toBe('GET /views');
    const dir = tmp();
    const rec = new RouteStartRecord({ dir, capabilityPrefixes: prefixes });
    rec.start('GET', '/secrets/drop/plain-words-token');
    rec.close();
    const text = fs.readFileSync(path.join(dir, ROUTE_START_FILE), 'utf8');
    expect(text).toContain('GET /secrets/drop/:x');
    expect(text).not.toContain('plain-words-token');
  });

  it('writes a fixed-size file of start and finish lines a reader outside the server can pair', () => {
    const dir = tmp();
    let t = Date.parse('2026-12-07T20:00:00Z');
    const rec = new RouteStartRecord({ dir, slots: 8, slotBytes: 120, now: () => (t += 1000), pid: 4242 });
    const file = path.join(dir, ROUTE_START_FILE);
    expect(fs.statSync(file).size).toBe(8 * 120);
    // Blank-filled, not NUL-filled: grep and cat read even a fresh file as text.
    expect(fs.readFileSync(file).includes(0)).toBe(false);
    const a = rec.start('GET', '/sessions?scope=pool');
    const b = rec.start('POST', '/messages/send');
    rec.finish(a, 200, 12.4);
    expect(fs.statSync(file).size).toBe(8 * 120); // every write is in place
    const { events, unfinished } = parseRouteStartRecord(fs.readFileSync(file, 'utf8'));
    expect(events.map((e) => `${e.kind} ${e.request} ${e.detail}`)).toEqual(['S 1 GET /sessions', 'S 2 POST /messages/send', 'F 1 200 12']);
    expect(unfinished.map((e) => e.detail)).toEqual(['POST /messages/send']); // the one a stall would name
    expect(events[0]).toMatchObject({ pid: 4242, at: '2026-12-07T20:00:01.000Z' });
    rec.close();
    void b;
  });

  it('wraps in place, keeping the newest events, and records a client that went away as closed', () => {
    const dir = tmp();
    const rec = new RouteStartRecord({ dir, slots: 4, slotBytes: 100 });
    const ids = [1, 2, 3].map((n) => rec.start('GET', `/r${n}`));
    rec.finish(ids[2], 'closed', 5);
    rec.start('GET', '/r4');
    rec.start('GET', '/r5');
    const { events } = parseRouteStartRecord(fs.readFileSync(path.join(dir, ROUTE_START_FILE), 'utf8'));
    expect(events.map((e) => e.event)).toEqual([3, 4, 5, 6]);
    expect(events.find((e) => e.kind === 'F')?.detail).toBe('closed 5');
    expect(fs.statSync(path.join(dir, ROUTE_START_FILE)).size).toBe(400);
  });

  it("keeps the previous process's record as .prev at boot: a restart does not erase what a stalled server was doing", () => {
    const dir = tmp();
    const first = new RouteStartRecord({ dir, slots: 4, slotBytes: 100, pid: 1 });
    first.start('GET', '/stalled-here');
    first.close();
    const second = new RouteStartRecord({ dir, slots: 4, slotBytes: 100, pid: 2 });
    const prev = parseRouteStartRecord(fs.readFileSync(path.join(dir, `${ROUTE_START_FILE}.prev`), 'utf8'));
    expect(prev.unfinished.map((e) => `${e.pid} ${e.detail}`)).toEqual(['1 GET /stalled-here']);
    expect(parseRouteStartRecord(fs.readFileSync(path.join(dir, ROUTE_START_FILE), 'utf8')).events).toEqual([]);
    second.close();
  });

  it('a failed write turns the record off once and never throws into the request', () => {
    const dir = tmp();
    const failures: unknown[] = [];
    const rec = new RouteStartRecord({ dir, slots: 4, slotBytes: 100, onFailure: (e) => failures.push(e) });
    rec.close(); // the handle is gone (close() itself reports nothing): the next write would fail if attempted
    expect(rec.enabled).toBe(false);
    expect(rec.start('GET', '/x')).toBe(0);
    expect(() => rec.finish(1, 200, 1)).not.toThrow();
    const blocked = path.join(tmp(), 'not-a-dir');
    fs.writeFileSync(blocked, 'file, not a folder');
    const bad = new RouteStartRecord({ dir: blocked, onFailure: (e) => failures.push(e) });
    expect(bad.enabled).toBe(false);
    expect(failures).toHaveLength(1);
    // A reporter that throws must not escape a write (it runs inside a response listener).
    const throwing = new RouteStartRecord({ dir: blocked, onFailure: () => { throw new Error('reporter down'); } });
    expect(throwing.enabled).toBe(false);
  });

  it('keeps every line inside its slot: an overlong line is cut and still ends its slot', () => {
    const dir = tmp();
    const rec = new RouteStartRecord({ dir, slots: 4, slotBytes: 64 });
    rec.start('GET', `/${'abc/'.repeat(30)}end`);
    rec.start('GET', '/next');
    const buf = fs.readFileSync(path.join(dir, ROUTE_START_FILE));
    expect(buf.length).toBe(256);
    expect(buf[63]).toBe(0x0a);
    const { events } = parseRouteStartRecord(buf.toString('latin1'));
    expect(events.map((e) => e.detail.slice(0, 12))).toEqual(['GET /abc/abc', 'GET /next']);
  });
});
