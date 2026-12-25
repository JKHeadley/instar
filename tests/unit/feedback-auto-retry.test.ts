// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Every machine retries its own un-forwarded feedback (2026-11-29). A standby machine runs no
 * scheduled jobs, so before this the `feedback-retry` job (lead machine only, its own store only)
 * never retried a standby's failed forwards. Covers: the in-process timer, one retry pass at a time,
 * a retry never deleting an item submitted while it ran, and the cap keeping un-forwarded items.
 */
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
    fs.writeFileSync(file, JSON.stringify([item('fb-a', false), item('fb-b', false)]));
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

    fs.writeFileSync(file, JSON.stringify([...read(), item('fb-c', false)]));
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
    fs.writeFileSync(file, JSON.stringify([item('fb-a', false)]));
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
    fs.writeFileSync(file, JSON.stringify([item('fb-old', false)]));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    global.fetch = vi.fn().mockImplementation(async () => { await gate; return ok(); }) as unknown as typeof fetch;
    const m = mgr();
    const pass = m.retryUnforwarded();
    // A submit lands while the retry's network call is outstanding (written directly, as submit()
    // would after its own forward fails).
    fs.writeFileSync(file, JSON.stringify([...read(), item('fb-new', false)]));
    release();
    expect(await pass).toEqual({ retried: 1, succeeded: 1 });
    const after = read();
    expect(after.map((f) => f.id)).toEqual(['fb-old', 'fb-new']);
    expect(after.find((f) => f.id === 'fb-old')?.forwarded).toBe(true);
    expect(after.find((f) => f.id === 'fb-new')?.forwarded).toBe(false);
  });

  it('keeps the snapshot when the file cannot be read back after the network calls', async () => {
    fs.writeFileSync(file, JSON.stringify([item('fb-a', false), item('fb-b', true)]));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    global.fetch = vi.fn().mockImplementation(async () => { await gate; return ok(); }) as unknown as typeof fetch;
    const pass = mgr().retryUnforwarded();
    fs.writeFileSync(file, '{ not json');
    release();
    expect(await pass).toEqual({ retried: 1, succeeded: 1 });
    expect(read().map((f) => [f.id, f.forwarded])).toEqual([['fb-a', true], ['fb-b', true]]);
  });

  it('adds a random delay of at most the jitter to the first retry', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fs.writeFileSync(file, JSON.stringify([item('fb-a', false)]));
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
