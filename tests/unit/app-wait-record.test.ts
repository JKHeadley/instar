import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AppWaitRecord } from '../../src/monitoring/AppWaitRecord.js';

const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'app-waits-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/app-wait-record.test.ts' }); });
const at = (iso: string) => Date.parse(iso);

describe('AppWaitRecord', () => {
  it('a restart inside an hour adds up: the middle, the slowest twentieth and the longest are those of all requests', async () => {
    const dir = path.join(tmp(), 'w');
    const now = () => at('2030-05-01T10:30:00Z');
    const first = new AppWaitRecord(dir, now);
    for (let i = 0; i < 90; i++) first.note({ pattern: 'GET /mobile/chat', caller: 'phone', ms: 100, hungUp: false });
    await first.close();
    const file = path.join(dir, '2030-05-01.app-waits.jsonl');
    fs.appendFileSync(file, ' '.repeat(70000) + '{"cut":\n');
    const second = new AppWaitRecord(dir, now);
    for (let i = 0; i < 9; i++) second.note({ pattern: 'GET /mobile/chat', caller: 'phone', ms: 2000, hungUp: false });
    second.note({ pattern: 'GET /mobile/chat', caller: 'phone', ms: 9000, hungUp: true });
    const { waits, unreadableLines } = await second.read(24);
    expect(unreadableLines).toBe(1);
    expect(waits).toHaveLength(1);
    expect(waits[0]).toMatchObject({ route: 'GET /mobile/chat', caller: 'phone', count: 100, longestMs: 9000, hungUp: 1 });
    expect(waits[0].medianMs).toBeGreaterThanOrEqual(100);
    expect(waits[0].medianMs).toBeLessThanOrEqual(110);
    expect(waits[0].slowestTwentiethMs).toBeGreaterThanOrEqual(2000);
    expect(waits[0].slowestTwentiethMs).toBeLessThanOrEqual(2200);
  });

  it('uploads, downloads and streams do not spoil the longest wait', async () => {
    const r = new AppWaitRecord(path.join(tmp(), 'w'), () => at('2030-05-01T10:30:00Z'));
    r.note({ pattern: 'GET /mobile/chat', caller: 'phone', ms: 50, hungUp: false });
    r.note({ pattern: 'PUT /mobile/media/uploads/:uploadId/chunks/:index', caller: 'phone', ms: 60_000, hungUp: false });
    r.note({ pattern: 'GET /sessions/:name/live', caller: 'browser', ms: 900_000, hungUp: true, contentType: 'text/event-stream; charset=utf-8' });
    const got = await r.read(1);
    expect(got.waits.map((w) => w.longestMs)).toEqual([50]);
    expect(got.longConnections).toBe(2);
  });

  it('writes an hour when the next begins, keeps hours apart when asked, and removes only its own files after 60 days', async () => {
    const dir = path.join(tmp(), 'w');
    fs.mkdirSync(dir);
    for (const f of ['2030-02-28.app-waits.jsonl', '2030-03-05.app-waits.jsonl', 'a note.txt']) fs.writeFileSync(path.join(dir, f), '');
    let clock = at('2030-05-01T10:59:00Z');
    const r = new AppWaitRecord(dir, () => clock);
    r.note({ pattern: 'GET /sessions', caller: 'agent', ms: 5, hungUp: false });
    clock = at('2030-05-01T11:01:00Z');
    r.note({ pattern: 'GET /sessions', caller: 'agent', ms: 5, hungUp: false });
    const { waits } = await r.read(24, true);
    expect(waits.map((w) => [w.hour, w.count])).toEqual([['2030-05-01T10:00Z', 1], ['2030-05-01T11:00Z', 1]]);
    expect(fs.readdirSync(dir).sort()).toEqual(['2030-03-05.app-waits.jsonl', '2030-05-01.app-waits.jsonl', 'a note.txt']);
  });

  it('a folder that cannot be written costs that hour and says so; counting goes on', async () => {
    const dir = path.join(tmp(), 'w');
    let clock = at('2030-05-01T10:59:00Z');
    fs.writeFileSync(dir, 'a file where the folder should be');
    const r = new AppWaitRecord(dir, () => clock);
    r.note({ pattern: 'GET /sessions', caller: 'agent', ms: 5, hungUp: false });
    clock = at('2030-05-01T11:01:00Z');
    r.note({ pattern: 'GET /sessions', caller: 'agent', ms: 7, hungUp: false });
    await r.close();
    SafeFsExecutor.safeRmSync(dir, { force: true, operation: 'tests/unit/app-wait-record.test.ts' });
    expect(await r.read(24)).toMatchObject({ waits: [], unwrittenHours: 2 });
  });
});
