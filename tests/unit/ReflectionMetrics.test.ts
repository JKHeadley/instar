/**
 * Unit tests for ReflectionMetrics
 *
 * Tests the usage-based reflection trigger system:
 * tool call tracking, session counting, threshold checking,
 * reflection recording, and self-tuning.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ReflectionMetrics } from '../../src/monitoring/ReflectionMetrics.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function createTempStateDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'reflection-metrics-test-'));
}

describe('ReflectionMetrics', () => {
  let stateDir: string;

  beforeEach(() => {
    stateDir = createTempStateDir();
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ReflectionMetrics.test.ts:28' });
  });

  describe('initialization', () => {
    it('starts with zero counters', () => {
      const metrics = new ReflectionMetrics(stateDir);
      const check = metrics.check();
      expect(check.metrics.toolCalls).toBe(0);
      expect(check.metrics.sessions).toBe(0);
      expect(check.suggested).toBe(false);
    });

    it('has default thresholds', () => {
      const metrics = new ReflectionMetrics(stateDir);
      const check = metrics.check();
      expect(check.thresholds.toolCalls).toBe(50);
      expect(check.thresholds.sessions).toBe(3);
      expect(check.thresholds.minutes).toBe(120);
    });
  });

  describe('tool call tracking', () => {
    it('increments tool call counter', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.recordToolCall();
      metrics.recordToolCall();
      metrics.recordToolCall();
      expect(metrics.check().metrics.toolCalls).toBe(3);
    });

    it('suggests reflection when threshold crossed', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.updateThresholds({ toolCalls: 3 });
      metrics.recordToolCall();
      metrics.recordToolCall();
      expect(metrics.check().suggested).toBe(false);
      metrics.recordToolCall();
      const check = metrics.check();
      expect(check.suggested).toBe(true);
      expect(check.exceededThresholds).toContain('toolCalls');
    });
  });

  describe('session tracking', () => {
    it('increments session counter', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.recordSessionStart();
      metrics.recordSessionStart();
      expect(metrics.check().metrics.sessions).toBe(2);
    });

    it('suggests reflection when session threshold crossed', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.updateThresholds({ sessions: 2 });
      metrics.recordSessionStart();
      expect(metrics.check().suggested).toBe(false);
      metrics.recordSessionStart();
      expect(metrics.check().suggested).toBe(true);
    });
  });

  describe('reflection recording', () => {
    it('resets counters when reflection is recorded', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.recordToolCall();
      metrics.recordToolCall();
      metrics.recordSessionStart();
      expect(metrics.check().metrics.toolCalls).toBe(2);

      metrics.recordReflection('quick');
      const check = metrics.check();
      expect(check.metrics.toolCalls).toBe(0);
      expect(check.metrics.sessions).toBe(0);
    });

    it('adds to history', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.recordToolCall();
      metrics.recordReflection('deep');

      const data = metrics.getData();
      expect(data.history).toHaveLength(1);
      expect(data.history[0].type).toBe('deep');
      expect(data.history[0].toolCallsAtReflection).toBe(1);
    });

    it('records last reflection type', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.recordReflection('grounding');
      expect(metrics.getData().lastReflectionType).toBe('grounding');
    });
  });

  describe('self-tuning thresholds', () => {
    it('updates specific thresholds', () => {
      const metrics = new ReflectionMetrics(stateDir);
      metrics.updateThresholds({ toolCalls: 100 });
      expect(metrics.check().thresholds.toolCalls).toBe(100);
      expect(metrics.check().thresholds.sessions).toBe(3); // unchanged
    });
  });

  describe('persistence', () => {
    it('survives reinstantiation', () => {
      const m1 = new ReflectionMetrics(stateDir);
      m1.recordToolCall();
      m1.recordToolCall();
      m1.recordSessionStart();

      m1.updateThresholds({}); // written at once, with the counts so far
      const m2 = new ReflectionMetrics(stateDir);
      expect(m2.check().metrics.toolCalls).toBe(2);
      expect(m2.check().metrics.sessions).toBe(1);
    });

    describe('while tools are running', () => {
      const onDisk = () => JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'reflection-metrics.json'), 'utf-8'));
      beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
      afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

      it('many tool calls wait for no disk and share one write', async () => {
        const metrics = new ReflectionMetrics(stateDir);
        const waiting = vi.spyOn(fs, 'writeFileSync');
        const behind = vi.spyOn(fs.promises, 'writeFile');
        for (let i = 0; i < 200; i++) metrics.recordToolCall();
        expect(metrics.check().metrics.toolCalls).toBe(200);
        expect(waiting).not.toHaveBeenCalled();
        vi.advanceTimersByTime(60_000);
        await vi.waitFor(() => expect(onDisk().toolCallsSinceReflection).toBe(200));
        expect(behind).toHaveBeenCalledTimes(1);
        expect(waiting).not.toHaveBeenCalled();
      });

      it('a stop writes the counts that were still waiting', () => {
        const before = process.listeners('exit');
        const metrics = new ReflectionMetrics(stateDir);
        metrics.recordToolCall();
        metrics.recordSessionStart();
        // Only the listener of this object is called: the test run itself does not end.
        for (const l of process.listeners('exit').filter(l => !before.includes(l))) l(0);
        expect(onDisk()).toMatchObject({ toolCallsSinceReflection: 1, sessionsSinceReflection: 1 });
      });

      it('a slow write that began earlier never undoes a reflection, not even for a moment', async () => {
        const before = process.listeners('exit');
        const metrics = new ReflectionMetrics(stateDir);
        const real = fs.promises.writeFile;
        let release = () => {};
        const held = new Promise<void>(resolve => { release = resolve; });
        const behind = vi.spyOn(fs.promises, 'writeFile').mockImplementationOnce(async (...args) => { await held; return real(...args); });
        metrics.recordToolCall();
        vi.advanceTimersByTime(60_000);
        metrics.recordReflection('quick');
        metrics.recordToolCall();
        // A stop while the older write is still under way: only this object's listener is called.
        for (const l of process.listeners('exit').filter(l => !before.includes(l))) l(0);
        expect(onDisk()).toMatchObject({ toolCallsSinceReflection: 1, lastReflectionType: 'quick' });
        release();
        expect(behind).toHaveBeenCalledTimes(1);
        await behind.mock.results[0].value;
        await new Promise(resolve => setImmediate(resolve));
        // Looked at before any later write could repair it.
        expect(behind).toHaveBeenCalledTimes(1);
        expect(onDisk()).toMatchObject({ toolCallsSinceReflection: 1, lastReflectionType: 'quick' });
      });

      it('a write that failed is tried again without a new count, and a stop would still write it', async () => {
        const listeners = process.listenerCount('exit');
        const metrics = new ReflectionMetrics(stateDir);
        const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
        const behind = vi.spyOn(fs.promises, 'writeFile').mockRejectedValueOnce(new Error('disk is full'));
        metrics.recordToolCall();
        vi.advanceTimersByTime(60_000);
        await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));
        expect(process.listenerCount('exit')).toBe(listeners + 1);
        vi.advanceTimersByTime(60_000);
        await vi.waitFor(() => expect(onDisk().toolCallsSinceReflection).toBe(1));
        expect(behind).toHaveBeenCalledTimes(2);
        await vi.waitFor(() => expect(process.listenerCount('exit')).toBe(listeners));
      });
    });

    it('preserves history across reinstantiation', () => {
      const m1 = new ReflectionMetrics(stateDir);
      m1.recordReflection('quick');

      const m2 = new ReflectionMetrics(stateDir);
      expect(m2.getData().history).toHaveLength(1);
    });

    it('handles corrupted file gracefully', () => {
      const metricsFile = path.join(stateDir, 'state', 'reflection-metrics.json');
      fs.mkdirSync(path.dirname(metricsFile), { recursive: true });
      fs.writeFileSync(metricsFile, 'not valid json!!!');

      const metrics = new ReflectionMetrics(stateDir);
      // Should start fresh, not crash
      expect(metrics.check().metrics.toolCalls).toBe(0);
    });
  });
});
