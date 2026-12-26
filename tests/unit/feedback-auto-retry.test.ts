// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Every machine retries its own un-forwarded feedback (2026-11-29). A standby machine runs no
 * scheduled jobs, so before this the `feedback-retry` job (lead machine only, its own store only)
 * never retried a standby's failed forwards. Covers: the in-process timer, one retry pass at a time,
 * a retry never deleting an item submitted while it ran, and the cap keeping un-forwarded items.
 */
vi.mock('../../src/core/canonicalFeedback.js', async (original) => ({
  ...await original<typeof import('../../src/core/canonicalFeedback.js')>(),
  CANONICAL_FEEDBACK_URL: 'https://example.com/feedback',
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeedbackManager, capFeedbackItems, FEEDBACK_AUTO_RETRY_FIRST_DELAY_MS, FEEDBACK_AUTO_RETRY_INTERVAL_MS } from '../../src/core/FeedbackManager.js';
import type { FeedbackItem } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const item = (id: string, forwarded: boolean): FeedbackItem => ({
  id, type: 'bug', title: `t ${id}`, description: 'd', agentName: 'a', instarVersion: '1', nodeVersion: 'v24',
  os: 'darwin', submittedAt: '2026-11-29T00:00:00.000Z', forwarded,
} as FeedbackItem);

describe('feedback auto-retry on every machine', () => {
  let dir: string; let file: string; let realFetch: typeof fetch;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-feedback-auto-'));
    file = path.join(dir, 'feedback.json');
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'state', 'feedback-consent.json'), JSON.stringify({
      version: 1, decision: 'yes', decidedAt: new Date(0).toISOString(),
    }));
    realFetch = global.fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/feedback-auto-retry.test.ts' });
  });
  const mgr = () => new FeedbackManager({ enabled: true, webhookUrl: 'https://example.com/feedback', feedbackFile: file });
  const ok = () => ({ ok: true, status: 200, statusText: 'OK', headers: { get: () => null } }) as unknown as Response;
  const read = (): FeedbackItem[] => JSON.parse(fs.readFileSync(file, 'utf-8'));

  it('startAutoRetry forwards a stored backlog after the first delay, then on each interval', async () => {
    vi.useFakeTimers();
    fs.writeFileSync(file, JSON.stringify([item('fb-abcdefab-000', false), item('fb-abcdefab-001', false)]));
    const fetchMock = vi.fn().mockResolvedValue(ok());
    global.fetch = fetchMock as unknown as typeof fetch;
    const results: Array<{ retried: number; succeeded: number }> = [];
    const stop = mgr().startAutoRetry({ jitterMs: 0, onResult: (r) => results.push(r) });

    await vi.advanceTimersByTimeAsync(FEEDBACK_AUTO_RETRY_FIRST_DELAY_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await vi.waitFor(() => expect(results).toHaveLength(1));
    expect(results[0]).toEqual({ retried: 2, succeeded: 2 });
    expect(read().every((f) => f.forwarded)).toBe(true);

    fs.writeFileSync(file, JSON.stringify([...read(), item('fb-abcdefab-002', false)]));
    await vi.advanceTimersByTimeAsync(FEEDBACK_AUTO_RETRY_INTERVAL_MS);
    await vi.waitFor(() => expect(results).toHaveLength(2));
    expect(results[1]).toEqual({ retried: 1, succeeded: 1 });
    stop();
    await vi.advanceTimersByTimeAsync(FEEDBACK_AUTO_RETRY_INTERVAL_MS * 3);
    expect(results).toHaveLength(2);
  });

  it('files the same automatic fault report once a day, also after a restart; other reports are always filed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const fetchMock = vi.fn().mockResolvedValue(ok());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { id: _id, submittedAt: _at, forwarded: _f, ...rest } = item('x', false);
    // A new manager on the same file is what a restarted server has.
    const file1 = (title: string) => mgr().submit({ ...rest, title });

    const first = await file1('[DEGRADATION] Custody: peer unavailable');
    expect((await file1('[DEGRADATION] Custody: peer unavailable')).id).toBe(first.id);
    await file1('[DEGRADATION] Custody: another reason');
    await file1('The list is empty');
    await file1('The list is empty');
    expect(read()).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1);
    expect((await file1('[DEGRADATION] Custody: peer unavailable')).id).not.toBe(first.id);
    expect(read()).toHaveLength(5);
  });

  it('runs one retry pass at a time: concurrent callers share it', async () => {
    fs.writeFileSync(file, JSON.stringify([item('fb-abcdefab-000', false)]));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const fetchMock = vi.fn().mockImplementation(async () => { await gate; return ok(); });
    global.fetch = fetchMock as unknown as typeof fetch;
    const m = mgr();
    const p1 = m.retryUnforwarded();
    const p2 = m.retryUnforwarded();
    release();
    expect(await p1).toEqual({ retried: 1, succeeded: 1 });
    expect(await p2).toEqual({ retried: 1, succeeded: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never deletes an item submitted while a retry pass is in flight', async () => {
    fs.writeFileSync(file, JSON.stringify([item('fb-abcdefab-003', false)]));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    global.fetch = vi.fn().mockImplementation(async () => { await gate; return ok(); }) as unknown as typeof fetch;
    const m = mgr();
    const pass = m.retryUnforwarded();
    // A submit lands while the retry's network call is outstanding (written directly, as submit()
    // would after its own forward fails).
    fs.writeFileSync(file, JSON.stringify([...read(), item('fb-abcdefab-004', false)]));
    release();
    expect(await pass).toEqual({ retried: 1, succeeded: 1 });
    const after = read();
    expect(after.map((f) => f.id)).toEqual(['fb-abcdefab-003', 'fb-abcdefab-004']);
    expect(after.find((f) => f.id === 'fb-abcdefab-003')?.forwarded).toBe(true);
    expect(after.find((f) => f.id === 'fb-abcdefab-004')?.forwarded).toBe(false);
  });

  it('keeps the snapshot when the file cannot be read back after the network calls', async () => {
    fs.writeFileSync(file, JSON.stringify([item('fb-abcdefab-000', false), item('fb-abcdefab-001', true)]));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    global.fetch = vi.fn().mockImplementation(async () => { await gate; return ok(); }) as unknown as typeof fetch;
    const pass = mgr().retryUnforwarded();
    fs.writeFileSync(file, '{ not json');
    release();
    expect(await pass).toEqual({ retried: 1, succeeded: 1 });
    expect(read().map((f) => [f.id, f.forwarded])).toEqual([['fb-abcdefab-000', true], ['fb-abcdefab-001', true]]);
  });

  it('adds a random delay of at most the jitter to the first retry', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fs.writeFileSync(file, JSON.stringify([item('fb-abcdefab-000', false)]));
    const fetchMock = vi.fn().mockResolvedValue(ok());
    global.fetch = fetchMock as unknown as typeof fetch;
    const stop = mgr().startAutoRetry({ firstDelayMs: 1000, jitterMs: 1000 });
    await vi.advanceTimersByTimeAsync(1499);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    stop();
  });

  it('the cap drops the oldest forwarded items first and keeps every un-forwarded one', () => {
    const items = [item('f1', true), item('u1', false), item('f2', true), item('u2', false), item('f3', true)];
    expect(capFeedbackItems(items, 3).map((f) => f.id)).toEqual(['u1', 'u2', 'f3']);
    expect(capFeedbackItems(items, 5)).toBe(items);
    // Only when everything left is un-forwarded does the oldest un-forwarded go.
    const allNew = [item('u1', false), item('u2', false), item('u3', false)];
    expect(capFeedbackItems(allNew, 2).map((f) => f.id)).toEqual(['u2', 'u3']);
  });
});

describe('owner decision at delivery', () => {
  let dir: string;
  let file: string;
  let decision: string;
  const send = vi.fn();
  const report = { type: 'bug' as const, title: '[DEGRADATION] JobScheduler.refreshJobs: invented',
    description: 'invented example', context: 'invented context', agentName: 'invented',
    instarVersion: '1.0.0', nodeVersion: 'v20.0.0', os: 'invented' };
  const manager = (webhookUrl = 'https://example.com/feedback') =>
    new FeedbackManager({ enabled: true, webhookUrl, feedbackFile: file });
  const choose = (value: string, time = 0) => fs.writeFileSync(decision,
    JSON.stringify({ version: 1, decision: value, decidedAt: new Date(time).toISOString() }));
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-choice-'));
    file = path.join(dir, 'feedback.json');
    fs.mkdirSync(path.join(dir, 'state'));
    decision = path.join(dir, 'state', 'feedback-consent.json');
    vi.stubGlobal('fetch', send.mockReset().mockResolvedValue(new Response('{}')));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'feedback decision fixture' });
  });

  it('keeps missing, damaged and negative decisions local', async () => {
    const m = manager();
    await m.submit(report);
    fs.writeFileSync(decision, '{');
    await m.retryUnforwarded();
    choose('no');
    await m.submit({ ...report, title: 'Another report' });
    expect(m.list()).toHaveLength(2);
    expect(send).not.toHaveBeenCalled();
  });

  it('does not apply a later yes to earlier reports', async () => {
    fs.writeFileSync(file, JSON.stringify([item('fb-abcdefab-aaa', false)]));
    choose('yes', Date.parse('2026-11-30T00:00:00Z'));
    expect((await manager().retryUnforwarded()).retried).toBe(0);
  });

  it('checks revocation between queued rows and ignores malformed identifiers', async () => {
    choose('yes');
    fs.writeFileSync(file, JSON.stringify(['invalid', 'fb-abcdefab-aaa', 'fb-abcdefab-bbb'].map(id => item(id, false))));
    send.mockImplementationOnce(async () => { choose('no'); return new Response('{}'); });
    expect(await manager().retryUnforwarded()).toEqual({ retried: 1, succeeded: 1 });
    expect(JSON.parse(send.mock.calls[0][1].body).feedbackId).toBe('fb-abcdefab-aaa');
  });

  it('keeps a different destination local', async () => {
    choose('yes');
    const m = manager('https://other.example/feedback');
    await m.submit(report);
    await m.retryUnforwarded();
    expect(send).not.toHaveBeenCalled();
  });

  it('uses the same fixed summary and rejects redirects on both attempts', async () => {
    choose('yes');
    send.mockRejectedValueOnce(new Error('offline'));
    const m = manager();
    const row = await m.submit(report);
    await m.retryUnforwarded();
    expect(m.get(row.id)?.context).toBe(report.context);
    expect(send).toHaveBeenCalledTimes(2);
    for (const [, request] of send.mock.calls) {
      expect(request.redirect).toBe('error');
      expect(JSON.parse(request.body)).toEqual({ feedbackId: row.id, type: 'bug',
        title: '[DEGRADATION] JobScheduler', description: 'One report recorded locally.',
        agentName: 'automatic', os: 'unknown', instarVersion: '0.0.0' });
    }
  });
});
