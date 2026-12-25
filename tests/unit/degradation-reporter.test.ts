/**
 * Unit tests for DegradationReporter — the "loud fallback" standard.
 *
 * When a feature falls back to a secondary path, that's a bug. The reporter
 * ensures fallback activations are never silent: they log, file feedback,
 * alert via Telegram, and persist to disk.
 *
 * Born from the insight: "Fallbacks should only and always be associated
 * with a bug report back to Instar." — Justin, 2026-02-25
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DegradationReporter, reportToAgents, type NormalizedDegradationEvent } from '../../src/monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('DegradationReporter', () => {
  let tmpDir: string;

  beforeEach(() => {
    DegradationReporter.resetForTesting();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'degradation-test-'));
  });

  afterEach(() => {
    DegradationReporter.resetForTesting();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/degradation-reporter.test.ts:29' });
  });

  it('noteInMemory records the event with no console line, no file write and no dispatch (for callers on a stalled-disk path)', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 't', instarVersion: '0.0.0' });
    const dispatch = vi.fn(async () => undefined);
    reporter.setRemediator({ dispatch } as unknown as Parameters<typeof reporter.setRemediator>[0]);
    const spies = [
      vi.spyOn(fs, 'writeFileSync'), vi.spyOn(fs, 'appendFileSync'), vi.spyOn(fs, 'readFileSync'),
      vi.spyOn(fs, 'mkdirSync'), vi.spyOn(fs, 'renameSync'), vi.spyOn(fs, 'existsSync'),
      vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'log'),
    ];
    try {
      reporter.noteInMemory({ feature: 'RouteStartRecord', primary: 'p', fallback: 'f', reason: 'a write has been outstanding 6000 ms', impact: 'i' });
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect(dispatch).not.toHaveBeenCalled();
    const ev = reporter.getEvents().find((e) => e.feature === 'RouteStartRecord');
    expect(ev?.reason).toMatch(/outstanding/);
    expect(ev?.reported).toBe(false);
    expect(reporter.getUnreportedEvents().some((e) => e.feature === 'RouteStartRecord')).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, 'degradations.json'))).toBe(false);
  });

  it('is a singleton', () => {
    const a = DegradationReporter.getInstance();
    const b = DegradationReporter.getInstance();
    expect(a).toBe(b);
  });

  it('reports degradation events', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

    reporter.report({
      feature: 'TestFeature',
      primary: 'Primary path description',
      fallback: 'Fallback path description',
      reason: 'Primary failed because of X',
      impact: 'User sees degraded experience',
    });

    expect(reporter.hasDegradations()).toBe(true);
    expect(reporter.getEvents()).toHaveLength(1);

    const event = reporter.getEvents()[0];
    expect(event.feature).toBe('TestFeature');
    expect(event.reason).toBe('Primary failed because of X');
    expect(event.timestamp).toBeDefined();
    expect(event.reported).toBe(false); // No downstream connected yet
    expect(event.alerted).toBe(false);
  });

  it('persists events to disk', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

    reporter.report({
      feature: 'DiskTest',
      primary: 'Primary',
      fallback: 'Fallback',
      reason: 'Test persistence',
      impact: 'None',
    });

    const filePath = path.join(tmpDir, 'degradations.json');
    expect(fs.existsSync(filePath)).toBe(true);

    const persisted = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    expect(persisted).toHaveLength(1);
    expect(persisted[0].feature).toBe('DiskTest');
  });

  describe('the list of 100 stored events', () => {
    type Row = { feature: string; reason: string; timestamp: string; resolvedAt?: string };
    const file = () => path.join(tmpDir, 'degradations.json');
    const stored = () => JSON.parse(fs.readFileSync(file(), 'utf-8')) as Row[];
    const row = (feature: string, second: number) => ({
      feature, primary: 'Primary', fallback: 'Fallback', reason: `row ${second}`, impact: 'None',
      timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, second)).toISOString(), reported: false, alerted: false,
    });
    const report = (feature: string, reason: string) => {
      DegradationReporter.getInstance().report({ feature, primary: 'Primary', fallback: 'Fallback', reason, impact: 'None' });
      vi.advanceTimersByTime(1);
    };

    beforeEach(() => {
      vi.useFakeTimers();
      DegradationReporter.getInstance().configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
    });
    afterEach(() => { vi.useRealTimers(); });

    it('keeps an older, different fault after more than 100 repeats of another fault', () => {
      report('OlderFault', 'older fault');
      for (let i = 0; i < 150; i++) report('Repeating', `reason ${i % 3}`);
      expect(stored()).toHaveLength(100);
      expect(stored()[0]).toMatchObject({ feature: 'OlderFault', reason: 'older fault' });
    });

    it('counts the feature, so reasons with changing numbers push nothing out either', () => {
      report('OlderFault', 'older fault');
      for (let i = 0; i < 150; i++) report('Repeating', `took ${i} ms`);
      expect(stored().map(event => event.reason)).toEqual(['older fault', ...Array.from({ length: 99 }, (_, i) => `took ${i + 51} ms`)]);
    });

    it('drops the oldest event when every feature came once', () => {
      for (let i = 0; i < 101; i++) report(`Feature${i}`, 'once');
      expect(stored().map(event => event.feature)).toEqual(Array.from({ length: 100 }, (_, i) => `Feature${i + 1}`));
    });

    it('brings a longer file back to 100 events and stores the newest one', () => {
      fs.writeFileSync(file(), JSON.stringify([row('OlderFault', 0), ...Array.from({ length: 129 }, (_, i) => row('Repeating', i + 1))]));
      report('Repeating', 'newest');
      expect(stored()).toHaveLength(100);
      expect(stored()[0].feature).toBe('OlderFault');
      expect(stored().at(-1)!.reason).toBe('newest');
    });

    it('changes a stored event in place and adds no row when it is resolved in a full list', () => {
      report('OlderFault', 'older fault');
      for (let i = 0; i < 150; i++) report('Repeating', 'again');
      DegradationReporter.getInstance().resolveFeature('OlderFault');
      expect(stored()).toHaveLength(100);
      expect(stored()[0]).toMatchObject({ feature: 'OlderFault', resolvedAt: expect.any(String) });
      expect(stored().filter(event => event.feature === 'OlderFault')).toHaveLength(1);
    });
  });

  it('never sends internal-only events with user notifications enabled and preserves the queue flag', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
    const telegramSender = vi.fn(async () => undefined);
    reporter.connectDownstream({ telegramSender, alertTopicId: 7, notifyUser: true });
    reporter.report({ feature: 'lease.test', primary: 'P', fallback: 'F', reason: 'R', impact: 'I', internalOnly: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(telegramSender).not.toHaveBeenCalled();

    const dispatch = vi.fn(async () => undefined);
    reporter.setRemediator({ dispatch });
    reporter._setRestartPending(true);
    reporter.report({ feature: 'lease.queued', primary: 'P', fallback: 'F', reason: 'R', impact: 'I', internalOnly: true });
    expect(reporter._readRestartPendingQueue()[0]).toMatchObject({ internalOnly: true, legacy: { internalOnly: true } });
    reporter._setRestartPending(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(dispatch).not.toHaveBeenCalled();
    expect(telegramSender).not.toHaveBeenCalled();
  });

  it('blocks immediate and replayed structured internal-only delivery with an unflagged legacy payload', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
    const telegramSender = vi.fn(async () => undefined);
    const dispatch = vi.fn(async () => undefined);
    reporter.connectDownstream({ telegramSender, alertTopicId: 7, notifyUser: true });
    reporter.setRemediator({ dispatch });
    const structured: NormalizedDegradationEvent = {
      subsystem: 'lease.structured', errorCode: 'LEASE_DIAGNOSTIC', provenance: 'free-text',
      reason: { redacted: 'diagnostic', full: 'diagnostic' }, timestamp: new Date().toISOString(), monotonicTs: 1,
      internalOnly: true,
      legacy: {
        feature: 'lease.structured', primary: 'P', fallback: 'F', reason: 'R', impact: 'I',
        timestamp: new Date().toISOString(), reported: false, alerted: false,
      },
    };

    reporter.reportStructured(structured);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(dispatch).not.toHaveBeenCalled();

    reporter._setRestartPending(true);
    reporter.reportStructured(structured);
    const queued = reporter._readRestartPendingQueue()[0];
    expect(queued.internalOnly).toBe(true);
    expect(queued.legacy?.internalOnly).toBeUndefined();
    reporter.setRemediator(null);
    reporter._setRestartPending(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(telegramSender).not.toHaveBeenCalled();
  });

  it('logs to console with [DEGRADATION] prefix', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    reporter.report({
      feature: 'ConsoleTest',
      primary: 'Primary',
      fallback: 'Fallback',
      reason: 'Test logging',
      impact: 'None',
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('[DEGRADATION]');
    expect(warnSpy.mock.calls[0][0]).toContain('ConsoleTest');

    warnSpy.mockRestore();
  });

  it('reportToAgents records an internal-only event, contacts no person, and holds a repeat for an hour', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
    const telegramSender = vi.fn(async () => undefined);
    const dispatch = vi.fn(async () => undefined);
    reporter.connectDownstream({ telegramSender, alertTopicId: 7, notifyUser: true });
    reporter.setRemediator({ dispatch });
    const t0 = 5_000_000_000;
    expect(reportToAgents('AgentRoute.test', 'Needs the agent', 'body', t0)).toBe(true);
    expect(reportToAgents('AgentRoute.test', 'Needs the agent', 'body', t0 + 60_000)).toBe(false);
    expect(reportToAgents('AgentRoute.test', 'Needs the agent', 'body', t0 + 61 * 60_000)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const events = reporter.getEvents().filter((e) => e.feature === 'AgentRoute.test');
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.internalOnly === true)).toBe(true);
    expect(telegramSender).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    reporter.setRemediator(null);
  });

  it('drains queued events when downstream connects', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

    // Suppress console output
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Report BEFORE downstream is connected
    reporter.report({
      feature: 'QueueTest',
      primary: 'Primary',
      fallback: 'Fallback',
      reason: 'Queued event',
      impact: 'Delayed reporting',
    });

    expect(reporter.getEvents()[0].reported).toBe(false);

    // Connect downstream
    const feedbackSubmitter = vi.fn().mockResolvedValue({});
    const telegramSender = vi.fn().mockResolvedValue({});

    reporter.connectDownstream({
      feedbackSubmitter,
      telegramSender,
      alertTopicId: 42,
      notifyUser: true, // C1: these tests exercise the ALERT path; the gate now defaults OFF
    });

    // Wait for async drain — use vi.waitFor to handle CPU-loaded environments
    // where a fixed setTimeout may not be enough (the drain calls async reportEvent
    // which awaits feedbackSubmitter and telegramSender promises).
    await vi.waitFor(() => {
      expect(feedbackSubmitter).toHaveBeenCalledTimes(1);
      expect(telegramSender).toHaveBeenCalledTimes(1);
    }, { timeout: 2000, interval: 20 });

    // Verify the feedback submission
    const feedbackCall = feedbackSubmitter.mock.calls[0][0];
    expect(feedbackCall.type).toBe('bug');
    expect(feedbackCall.title).toContain('[DEGRADATION]');
    expect(feedbackCall.title).toContain('QueueTest');

    // Verify the Telegram alert
    expect(telegramSender.mock.calls[0][0]).toBe(42); // topicId
    expect(telegramSender.mock.calls[0][1]).toContain('Delayed reporting');

    // Event should now be marked as reported and alerted
    const event = reporter.getEvents()[0];
    expect(event.reported).toBe(true);
    expect(event.alerted).toBe(true);

    vi.restoreAllMocks();
  });

  it('tracks unreported events', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

    vi.spyOn(console, 'warn').mockImplementation(() => {});

    reporter.report({
      feature: 'A', primary: 'P', fallback: 'F',
      reason: 'R', impact: 'I',
    });
    reporter.report({
      feature: 'B', primary: 'P', fallback: 'F',
      reason: 'R', impact: 'I',
    });

    expect(reporter.getUnreportedEvents()).toHaveLength(2);

    vi.restoreAllMocks();
  });

  it('files the same fault once a day, another reason at once, and keeps every occurrence in the local record', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.0' });
      const feedbackSubmitter = vi.fn().mockResolvedValue({});
      reporter.connectDownstream({ feedbackSubmitter });
      const fault = (reason: string) => reporter.report({ feature: 'Custody', primary: 'P', fallback: 'F', reason, impact: 'I' });
      const settle = () => new Promise((resolve) => setImmediate(resolve));

      for (let i = 0; i < 20; i++) { fault('pin pending'); await settle(); }
      expect(feedbackSubmitter).toHaveBeenCalledTimes(1);
      expect(reporter.getEvents()).toHaveLength(20);

      fault('peer unavailable'); await settle();
      expect(feedbackSubmitter).toHaveBeenCalledTimes(2);

      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1);
      fault('pin pending'); await settle();
      expect(feedbackSubmitter).toHaveBeenCalledTimes(3);

      // A report that could not be filed is not on file: the next occurrence tries again.
      feedbackSubmitter.mockRejectedValueOnce(new Error('offline'));
      fault('third'); await settle();
      fault('third'); await settle();
      expect(feedbackSubmitter).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles feedback submission failure gracefully', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    reporter.report({
      feature: 'FailTest', primary: 'P', fallback: 'F',
      reason: 'R', impact: 'I',
    });

    const feedbackSubmitter = vi.fn().mockRejectedValue(new Error('webhook down'));
    reporter.connectDownstream({ feedbackSubmitter });

    // Wait for async drain — use vi.waitFor for robustness under CPU load
    await vi.waitFor(() => {
      expect(errorSpy).toHaveBeenCalled();
    }, { timeout: 2000, interval: 20 });

    // Should not throw — failure is logged, not propagated
    // Event stays unreported
    expect(reporter.getEvents()[0].reported).toBe(false);

    vi.restoreAllMocks();
  });

  // ── F-3 (NormalizedDegradationEvent shim, §A33 / §A50) ───────────

  describe('F-3 normalization shim', () => {
    it('legacy .report() produces a normalized event with provenance: free-text', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      // No remediator wired → legacy alert path runs unchanged (test 4
      // covers backward compat). Here we only assert the _normalize output.
      reporter.report({
        feature: 'PaymentSubsystem',
        primary: 'Real provider',
        fallback: 'Cache',
        reason: 'gateway timeout',
        impact: 'slow checkout',
      });

      const legacy = reporter.getEvents()[0];
      const normalized = reporter._normalize(legacy);

      expect(normalized.subsystem).toBe('PaymentSubsystem');
      expect(normalized.provenance).toBe('free-text');
      expect(normalized.errorCode).toBe('LEGACY_DEGRADATION');
      expect(normalized.reason.full).toBe('gateway timeout');
      expect(normalized.reason.redacted).toBeDefined();
      expect(typeof normalized.monotonicTs).toBe('number');
      expect(normalized.legacy).toBeDefined();
      expect(normalized.legacy?.feature).toBe('PaymentSubsystem');

      vi.restoreAllMocks();
    });

    it('reportStructured() preserves caller-provided provenance', async () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      const dispatched: NormalizedDegradationEvent[] = [];
      reporter.setRemediator({
        dispatch: async (e) => { dispatched.push(e); },
      });

      reporter.reportStructured({
        subsystem: 'lifeline',
        errorCode: 'SUPERVISOR_PROCESS_GONE',
        provenance: 'probe-id',
        reason: { redacted: 'pid 1234 missing', full: 'pid 1234 missing' },
        timestamp: '2026-05-13T00:00:00.000Z',
        monotonicTs: 12345,
      });

      await vi.waitFor(() => {
        expect(dispatched).toHaveLength(1);
      }, { timeout: 1000, interval: 10 });

      expect(dispatched[0].provenance).toBe('probe-id');
      expect(dispatched[0].errorCode).toBe('SUPERVISOR_PROCESS_GONE');
      expect(dispatched[0].subsystem).toBe('lifeline');

      vi.restoreAllMocks();
    });

    it('setRemediator(r) causes legacy events to flow to r.dispatch()', async () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      const feedbackSubmitter = vi.fn().mockResolvedValue({});
      const telegramSender = vi.fn().mockResolvedValue({});
      reporter.connectDownstream({ feedbackSubmitter, telegramSender, alertTopicId: 99, notifyUser: true });

      const dispatched: NormalizedDegradationEvent[] = [];
      reporter.setRemediator({
        dispatch: async (e) => { dispatched.push(e); },
      });

      reporter.report({
        feature: 'TopicMemory',
        primary: 'SQLite',
        fallback: 'JSONL',
        reason: 'better-sqlite3 failed',
        impact: 'no summaries',
      });

      await vi.waitFor(() => {
        expect(dispatched).toHaveLength(1);
      }, { timeout: 1000, interval: 10 });

      // Legacy alert path MUST NOT have run.
      expect(feedbackSubmitter).not.toHaveBeenCalled();
      expect(telegramSender).not.toHaveBeenCalled();

      expect(dispatched[0].subsystem).toBe('TopicMemory');
      expect(dispatched[0].provenance).toBe('free-text');

      vi.restoreAllMocks();
    });

    it('with no remediator set, legacy alert path runs unchanged (backward compat)', async () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      // NO setRemediator() call — this is the backward-compat path.
      const feedbackSubmitter = vi.fn().mockResolvedValue({});
      const telegramSender = vi.fn().mockResolvedValue({});
      reporter.connectDownstream({ feedbackSubmitter, telegramSender, alertTopicId: 7, notifyUser: true });

      reporter.report({
        feature: 'BackwardCompat',
        primary: 'P', fallback: 'F',
        reason: 'r', impact: 'i',
      });

      // Legacy alert path should fire.
      await vi.waitFor(() => {
        expect(feedbackSubmitter).toHaveBeenCalledTimes(1);
        expect(telegramSender).toHaveBeenCalledTimes(1);
      }, { timeout: 2000, interval: 20 });

      vi.restoreAllMocks();
    });

    it('_setRestartPending(true) queues events to a durable file', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      reporter.setRemediator({ dispatch: async () => {} });
      reporter._setRestartPending(true);

      reporter.report({
        feature: 'A', primary: 'P', fallback: 'F',
        reason: 'r1', impact: 'i',
      });
      reporter.report({
        feature: 'B', primary: 'P', fallback: 'F',
        reason: 'r2', impact: 'i',
      });

      const queuePath = path.join(tmpDir, 'remediation', 'degradations-queue.jsonl');
      expect(fs.existsSync(queuePath)).toBe(true);

      const queued = reporter._readRestartPendingQueue();
      expect(queued).toHaveLength(2);
      expect(queued[0].subsystem).toBe('A');
      expect(queued[1].subsystem).toBe('B');

      vi.restoreAllMocks();
    });

    it('_setRestartPending(false) replays queued events', async () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      const dispatched: NormalizedDegradationEvent[] = [];
      reporter.setRemediator({
        dispatch: async (e) => { dispatched.push(e); },
      });
      reporter._setRestartPending(true);

      reporter.report({
        feature: 'Queued1', primary: 'P', fallback: 'F',
        reason: 'r', impact: 'i',
      });
      reporter.report({
        feature: 'Queued2', primary: 'P', fallback: 'F',
        reason: 'r', impact: 'i',
      });

      expect(dispatched).toHaveLength(0); // No dispatch during RestartPending

      reporter._setRestartPending(false);

      await vi.waitFor(() => {
        expect(dispatched).toHaveLength(2);
      }, { timeout: 1000, interval: 10 });

      expect(dispatched[0].subsystem).toBe('Queued1');
      expect(dispatched[1].subsystem).toBe('Queued2');

      // Queue file is cleaned up after successful replay.
      const queuePath = path.join(tmpDir, 'remediation', 'degradations-queue.jsonl');
      expect(fs.existsSync(queuePath)).toBe(false);

      vi.restoreAllMocks();
    });

    it('queue cap (1000 entries) trips drop-and-counter', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      reporter.setRemediator({ dispatch: async () => {} });

      // Pre-seed the queue with 1000 entries to hit the cap without
      // hammering the test with 1001 .report() calls (which would also
      // trip console-warn rate limits).
      const queueDir = path.join(tmpDir, 'remediation');
      fs.mkdirSync(queueDir, { recursive: true });
      const queuePath = path.join(queueDir, 'degradations-queue.jsonl');
      const filler = JSON.stringify({
        subsystem: 'filler', errorCode: 'X', provenance: 'free-text',
        reason: { redacted: 'x', full: 'x' },
        timestamp: '2026-01-01T00:00:00.000Z', monotonicTs: 0,
      }) + '\n';
      fs.writeFileSync(queuePath, filler.repeat(1000));

      reporter._setRestartPending(true);

      const beforeDrops = reporter._getQueueDropCount();
      reporter.report({
        feature: 'OverflowEvent', primary: 'P', fallback: 'F',
        reason: 'should be dropped', impact: 'i',
      });

      expect(reporter._getQueueDropCount()).toBe(beforeDrops + 1);

      // Sidecar drop-count file is written for cross-process visibility.
      const dropsSidecar = queuePath + '.drops.json';
      expect(fs.existsSync(dropsSidecar)).toBe(true);
      const drops = JSON.parse(fs.readFileSync(dropsSidecar, 'utf-8'));
      expect(drops.dropped).toBeGreaterThan(0);

      vi.restoreAllMocks();
    });

    it('redaction in _normalize strips secrets from reason', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      reporter.report({
        feature: 'AuthSubsystem',
        primary: 'P', fallback: 'F',
        reason: 'failed with token Bearer abcdef1234567890abcdef1234567890abcdef at /Users/justin/.instar/config.json',
        impact: 'i',
      });

      const legacy = reporter.getEvents()[0];
      const normalized = reporter._normalize(legacy);

      // Original full text retained.
      expect(normalized.reason.full).toContain('Bearer abcdef');
      expect(normalized.reason.full).toContain('/Users/justin');
      // Redacted form has the secrets stripped.
      expect(normalized.reason.redacted).not.toContain('abcdef1234567890');
      expect(normalized.reason.redacted).toContain('<REDACTED>');
      expect(normalized.reason.redacted).toContain('<HOME>');

      vi.restoreAllMocks();
    });

    it('errorCode extraction from legacy feature/reason works', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      // ABI-mismatch flavored reason text.
      reporter.report({
        feature: 'better-sqlite3-loader',
        primary: 'native',
        fallback: 'JSONL',
        reason: 'NODE_MODULE_VERSION 127 mismatch detected',
        impact: 'no summaries',
      });
      const abiNorm = reporter._normalize(reporter.getEvents()[0]);
      expect(abiNorm.errorCode).toBe('NATIVE_MODULE_ABI_MISMATCH');
      expect(abiNorm.provenance).toBe('free-text');

      // SQLite-error flavored reason text.
      reporter.report({
        feature: 'sqlite-writer',
        primary: 'SQLite',
        fallback: 'memory',
        reason: 'SQLITE_CORRUPT: database disk image is malformed',
        impact: 'data loss',
      });
      const sqliteNorm = reporter._normalize(reporter.getEvents()[1]);
      expect(sqliteNorm.errorCode).toBe('SQLITE_CORRUPT');

      // Unknown reason — falls back to LEGACY_DEGRADATION sentinel.
      reporter.report({
        feature: 'mystery',
        primary: 'P', fallback: 'F',
        reason: 'something happened that was not parseable',
        impact: 'i',
      });
      const mysteryNorm = reporter._normalize(reporter.getEvents()[2]);
      expect(mysteryNorm.errorCode).toBe('LEGACY_DEGRADATION');

      vi.restoreAllMocks();
    });
  });

  it('works without stateDir configured (no disk persistence)', () => {
    const reporter = DegradationReporter.getInstance();
    // Deliberately not calling configure()

    vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Should not throw
    reporter.report({
      feature: 'NoDisk', primary: 'P', fallback: 'F',
      reason: 'R', impact: 'I',
    });

    expect(reporter.hasDegradations()).toBe(true);
    const diskFile = path.join(tmpDir, 'degradations.json');
    expect(fs.existsSync(diskFile)).toBe(false); // No disk write without stateDir

    vi.restoreAllMocks();
  });

  // getRecentEvents — drives the /health status (and the dashboard "Degraded" badge).
  // Events are append-only and never self-clear, so /health windows them: an old
  // transient fallback that hasn't recurred must stop marking the system degraded,
  // while a persistent (re-reported) problem stays visible.
  describe('getRecentEvents (health-status windowing)', () => {
    const evt = { primary: 'p', fallback: 'f', reason: 'r', impact: 'i' };

    it('keeps recent events and ages out old ones (default 30-min window)', () => {
      vi.useFakeTimers();
      try {
        const reporter = DegradationReporter.getInstance();
        reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });

        vi.setSystemTime(new Date('2026-06-22T00:00:00.000Z'));
        reporter.report({ feature: 'OldFallback', ...evt });

        vi.setSystemTime(new Date('2026-06-22T00:45:00.000Z')); // 45 min later
        reporter.report({ feature: 'RecentFallback', ...evt });

        // The full log always retains every event…
        expect(reporter.getEvents()).toHaveLength(2);
        // …but only the one inside the 30-min window counts toward health.
        const recent = reporter.getRecentEvents();
        expect(recent).toHaveLength(1);
        expect(recent[0].feature).toBe('RecentFallback');
      } finally {
        vi.useRealTimers();
      }
    });

    it('honors an explicit window + now (within → counts, past → aged out)', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      reporter.report({ feature: 'F', ...evt });
      const t = Date.parse(reporter.getEvents()[0].timestamp);

      expect(reporter.getRecentEvents(30 * 60 * 1000, t + 10 * 60 * 1000)).toHaveLength(1);
      expect(reporter.getRecentEvents(30 * 60 * 1000, t + 31 * 60 * 1000)).toHaveLength(0);
    });

    it('keeps an event whose timestamp cannot be parsed (fail-safe: surface, never hide)', () => {
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.9.17' });
      reporter.report({ feature: 'F', ...evt });
      // Corrupt the stored timestamp to an unparseable value.
      (reporter as unknown as { events: Array<{ timestamp: string }> }).events[0].timestamp = 'not-a-date';
      // Even far past any window, an unparseable-timestamp event is still surfaced.
      expect(reporter.getRecentEvents(1, Date.now() + 10_000_000)).toHaveLength(1);
    });
  });
});
