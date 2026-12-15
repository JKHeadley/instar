import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request } from 'express';
import {
  AuthCallerRecord, collectRouteHeads, forwardedClaimOf, routeClassOf, writeAll,
} from '../../src/server/authCallerRecord.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const TOKEN = 'caller-record-secret-token-9f2c41aa';
const dirs: string[] = [];
function tmpFile(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-caller-'));
  dirs.push(d);
  return path.join(d, 'logs', 'auth-callers.jsonl');
}
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'auth-caller-test' });
});

function fakeReq(p: string, headers: Record<string, string | string[]> = {}, remote = '127.0.0.1', method = 'GET'): Request {
  return { path: p, method, headers, socket: { remoteAddress: remote } } as unknown as Request;
}
const rows = (file: string) => fs.readFileSync(file, 'utf-8').trim().split('\n').map((l) => JSON.parse(l));

describe('routeClassOf: a fixed set of registered heads, never a copied segment', () => {
  const heads = new Set(['jobs', 'view', 'passkeys']);
  it('keeps a registered literal head only', () => {
    expect(routeClassOf('/jobs/coverage-snapshot', heads)).toBe('/jobs');
    expect(routeClassOf('/passkeys/pool-state', heads)).toBe('/passkeys');
  });
  it('never copies an id, a word-only identifier or an unknown first segment', () => {
    expect(routeClassOf('/view/3f2a9c81d0e7', heads)).toBe('/view');
    expect(routeClassOf('/view/justinsecretword', heads)).toBe('/view');
    expect(routeClassOf('/justinsecretword', heads)).toBe('other');
    expect(routeClassOf('/hunter2/x', heads)).toBe('other');
    expect(routeClassOf('/', heads)).toBe('other');
    expect(routeClassOf('//jobs', heads)).toBe('other');
  });
});

describe('collectRouteHeads: literal heads of the app\'s own routes', () => {
  it('reads app routes, root routers and literal mounts; skips parameters and patterns', () => {
    const app = express();
    app.get('/alpha/:id', (_q, r) => r.end());
    app.get('/:anything', (_q, r) => r.end());
    app.get(/^\/regex/, (_q, r) => r.end());
    const root = express.Router(); root.post('/beta/x', (_q, r) => r.end());
    app.use(root);
    const mounted = express.Router(); mounted.get('/y', (_q, r) => r.end());
    app.use('/gamma', mounted);
    expect([...collectRouteHeads(app)].sort()).toEqual(['alpha', 'beta', 'gamma']);
  });
});

describe('forwardedClaimOf: a claim with its source, never a verified caller', () => {
  it('records a single well-formed address as unverified', () => {
    expect(forwardedClaimOf({ 'cf-connecting-ip': '203.0.113.9' })).toEqual({ claim: 'unverified', source: 'cf-connecting-ip', addr: '203.0.113.9' });
    expect(forwardedClaimOf({ 'x-forwarded-for': '2001:db8::1' })).toEqual({ claim: 'unverified', source: 'x-forwarded-for', addr: '2001:db8::1' });
  });
  it('refuses ambiguous and malformed values without an address', () => {
    expect(forwardedClaimOf({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })).toEqual({ claim: 'ambiguous', source: 'x-forwarded-for' });
    expect(forwardedClaimOf({ 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '198.51.100.2' })).toEqual({ claim: 'ambiguous', source: 'both' });
    expect(forwardedClaimOf({ 'cf-connecting-ip': ['1.1.1.1', '2.2.2.2'] })).toEqual({ claim: 'ambiguous', source: 'repeated-header' });
    expect(forwardedClaimOf({ 'cf-connecting-ip': 'not-an-ip' })).toEqual({ claim: 'malformed', source: 'cf-connecting-ip' });
    expect(forwardedClaimOf({})).toEqual({ claim: 'none' });
  });
});

describe('AuthCallerRecord', () => {
  it('aggregates per hour and key, and never writes the token, query or headers', () => {
    const file = tmpFile();
    const rec = new AuthCallerRecord({ file, routeHeads: () => new Set(['jobs']), now: () => Date.parse('2026-12-15T09:12:00Z') });
    const req = fakeReq('/jobs/x', { authorization: `Bearer ${TOKEN}`, 'x-instar-agentid': 'echo', cookie: 'c=1' });
    rec.note(req, 'accepted'); rec.note(req, 'accepted'); rec.note(fakeReq('/nope'), 'wrong-token');
    rec.flush();
    const text = fs.readFileSync(file, 'utf-8');
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(TOKEN.slice(0, 8));
    expect(text).not.toContain('c=1');
    expect(text).not.toContain('echo');
    expect(rows(file)).toEqual(expect.arrayContaining([
      expect.objectContaining({ hour: '2026-12-15T09:00Z', credential: 'agent-token', outcome: 'accepted', routeClass: '/jobs', socketAddr: '127.0.0.1', agentIdHeader: 'present', forwardedClaim: 'none', count: 2 }),
      expect.objectContaining({ outcome: 'wrong-token', routeClass: 'other', count: 1 }),
    ]));
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });

  it('holds the hourly key cap across flushes and keeps room for accepted traffic under a rejection flood', () => {
    const file = tmpFile();
    const rec = new AuthCallerRecord({ file, routeHeads: () => new Set(['jobs']), now: () => Date.parse('2026-12-15T09:00:00Z'), acceptedKeysPerHour: 2, rejectedKeysPerHour: 2 });
    for (let i = 1; i <= 3; i++) { rec.note(fakeReq('/jobs', {}, `10.0.0.${i}`), 'wrong-token'); rec.flush(); }
    for (let i = 4; i <= 50; i++) rec.note(fakeReq('/jobs', {}, `10.0.0.${i}`), 'wrong-token');
    rec.note(fakeReq('/jobs', {}, '192.168.1.5'), 'accepted');
    rec.flush();
    const all = rows(file);
    const rejectedKeys = new Set(all.filter((r) => r.outcome === 'wrong-token').map((r) => r.socketAddr));
    expect(rejectedKeys.size).toBe(2);
    expect(all.filter((r) => r.outcome === 'overflow-rejected').reduce((n, r) => n + r.count, 0)).toBe(48);
    expect(all).toEqual(expect.arrayContaining([expect.objectContaining({ outcome: 'accepted', socketAddr: '192.168.1.5' })]));
  });

  it('rotates at the size bound, keeps two files, and protects rotated files at 0600', () => {
    const file = tmpFile();
    let t = Date.parse('2026-12-15T00:00:00Z');
    const rec = new AuthCallerRecord({ file, routeHeads: () => new Set(), now: () => t, maxBytes: 600, keep: 2 });
    for (let h = 0; h < 12; h++) { t += 3_600_000; rec.note(fakeReq('/x', {}, `10.1.0.${h}`), 'accepted'); rec.flush(); }
    expect(fs.existsSync(`${file}.1`)).toBe(true);
    expect(fs.existsSync(`${file}.2`)).toBe(true);
    expect(fs.existsSync(`${file}.3`)).toBe(false);
    for (const f of [file, `${file}.1`, `${file}.2`]) expect(fs.statSync(f).mode & 0o777).toBe(0o600);
  });

  it('a write failure drops the flush, reports once an hour and never throws', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-caller-'));
    dirs.push(d);
    fs.writeFileSync(path.join(d, 'logs'), 'a file where the directory should be');
    const reasons: string[] = [];
    const rec = new AuthCallerRecord({ file: path.join(d, 'logs', 'auth-callers.jsonl'), routeHeads: () => new Set(), now: () => Date.parse('2026-12-15T09:00:00Z'), onWriteFailure: (r) => reasons.push(r) });
    rec.note(fakeReq('/x'), 'accepted'); expect(() => rec.flush()).not.toThrow();
    rec.note(fakeReq('/x'), 'accepted'); rec.flush();
    expect(rec.writeFailures).toBe(2);
    expect(reasons).toHaveLength(1);
  });

  it('refuses a link at the log path, at open and at rotation, and leaves the link target unchanged', () => {
    const file = tmpFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const target = path.join(path.dirname(path.dirname(file)), 'target.txt');
    fs.writeFileSync(target, 'untouched', { mode: 0o644 });
    const targetMode = fs.statSync(target).mode & 0o777;
    fs.symlinkSync(target, file);
    const reasons: string[] = [];
    let t = Date.parse('2026-12-15T00:00:00Z');
    const rec = new AuthCallerRecord({ file, routeHeads: () => new Set(), now: () => t, maxBytes: 1, keep: 2, onWriteFailure: (r) => reasons.push(r) });
    rec.note(fakeReq('/x'), 'accepted'); expect(() => rec.flush()).not.toThrow();
    // Rotation path: a regular log over the bound, with a link where a rotated file would go.
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'auth-caller-test' });
    fs.writeFileSync(file, 'x'.repeat(10), { mode: 0o600 });
    fs.symlinkSync(target, `${file}.1`);
    t += 3_600_000;
    rec.note(fakeReq('/x'), 'accepted'); expect(() => rec.flush()).not.toThrow();
    expect(rec.writeFailures).toBe(2);
    expect(reasons.length).toBeGreaterThan(0);
    expect(fs.readFileSync(target, 'utf-8')).toBe('untouched');
    expect(fs.statSync(target).mode & 0o777).toBe(targetMode);
    expect(fs.readFileSync(file, 'utf-8')).toBe('x'.repeat(10));
  });

  it('a short write is completed by further writes, and a stalled write reports failure instead of success', () => {
    const chunks: string[] = [];
    const short = (_fd: number, b: Buffer, off: number, len: number) => { const n = Math.min(3, len); chunks.push(b.subarray(off, off + n).toString()); return n; };
    writeAll(7, Buffer.from('abcdefgh'), short);
    expect(chunks.join('')).toBe('abcdefgh');
    let calls = 0;
    const stalled = (_fd: number, _b: Buffer, _off: number, len: number) => (calls++ === 0 ? Math.min(2, len) : 0);
    expect(() => writeAll(7, Buffer.from('abcdefgh'), stalled)).toThrow(/stopped after 2 of 8 bytes/);
  });
});

describe('authMiddleware noteCaller: outcomes, and a record never changes the response', () => {
  function appWith(noteCaller: (req: Request, o: string) => void) {
    const app = express();
    app.use(authMiddleware(TOKEN, 'echo', undefined, undefined, undefined, undefined, undefined, undefined, noteCaller as never));
    app.get('/jobs', (_q, r) => { r.json({ ok: true }); });
    return app;
  }
  it('notes accepted, wrong-token and agent-id-mismatch', async () => {
    const seen: string[] = [];
    const app = appWith((_r, o) => seen.push(o));
    await request(app).get('/jobs').set({ Authorization: `Bearer ${TOKEN}`, 'X-Instar-AgentId': 'echo' });
    await request(app).get('/jobs').set({ Authorization: 'Bearer wrong', 'X-Instar-AgentId': 'echo' });
    await request(app).get('/jobs').set({ Authorization: `Bearer ${TOKEN}`, 'X-Instar-AgentId': 'other-agent' });
    expect(seen).toEqual(['accepted', 'wrong-token', 'agent-id-mismatch']);
  });
  it('a throwing recorder leaves 200 and 403 unchanged', async () => {
    const app = appWith(() => { throw new Error('boom'); });
    expect((await request(app).get('/jobs').set({ Authorization: `Bearer ${TOKEN}`, 'X-Instar-AgentId': 'echo' })).status).toBe(200);
    expect((await request(app).get('/jobs').set({ Authorization: 'Bearer wrong', 'X-Instar-AgentId': 'echo' })).status).toBe(403);
  });
});
