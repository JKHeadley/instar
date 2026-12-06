import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StudioServingTrace, traceStudioSync } from '../../src/monitoring/StudioServingTrace.js';

const build = 'a'.repeat(64);
const cap = 5 * 1024 * 1024;
const roots: string[] = [];

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-trace-test-'));
  roots.push(root);
  const logs = path.join(root, 'logs');
  return { root, logs, marker: path.join(logs, 'studio-serving-trace.arm.json'), output: path.join(logs, 'studio-serving-trace.jsonl') };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;
type Internals = { checkArm(): Promise<void>; stop(): void; bytes: number; file: { close(): Promise<void> }; dropped: number; queue: string[] };
const internals = (trace: StudioServingTrace) => trace as unknown as Internals;
const traces: StudioServingTrace[] = [];
const bootFiles = new WeakMap<StudioServingTrace, string>();

async function start(input: Fixture) {
  const existing = new Set(await fs.readdir(input.logs).catch(() => []));
  const trace = await StudioServingTrace.start(input.root, build);
  const descriptor = (await fs.readdir(input.logs)).find((name) => name.includes('.boot-') && !existing.has(name))!;
  bootFiles.set(trace, descriptor);
  traces.push(trace);
  return trace;
}

async function arm(input: Fixture, trace: StudioServingTrace, overrides = {}) {
  const descriptor = bootFiles.get(trace)!;
  const identity = JSON.parse(await fs.readFile(path.join(input.logs, descriptor), 'utf8'));
  await fs.writeFile(input.marker, JSON.stringify({ ...identity, expiresAt: Date.now() + 60_000, ...overrides }), { mode: 0o600 });
  await internals(trace).checkArm();
}

afterEach(() => {
  for (const trace of traces.splice(0)) internals(trace).stop();
  for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'studio-trace-test-cleanup' });
});

describe('Studio serving trace', () => {
  it('stays off without a boot/build-matched, bounded arm', async () => {
    const input = await fixture();
    const trace = await start(input);
    expect(trace.begin('message-stats')).toBeUndefined();
    await arm(input, trace, { build: 'b'.repeat(64) });
    expect(trace.begin('message-stats')).toBeUndefined();
    await arm(input, trace, { expiresAt: Date.now() + 21 * 60_000 });
    expect(trace.begin('message-stats')).toBeUndefined();
    await expect(fs.stat(input.output)).rejects.toMatchObject({ code: 'ENOENT' });
    const observed = traceStudioSync('message-stats', () => 'ordinary result');
    expect(observed).toBe('ordinary result');
  });

  it('writes only the fixed schema, preserves errors, and disarms before capture', async () => {
    const input = await fixture();
    const trace = await start(input);
    await arm(input, trace);
    const sensitive = 'synthetic-secret-body raw-path session-id';
    const span = trace.begin('delivery-effect', {
      characters: sensitive.length, multiline: true,
      ...({ payload: sensitive, queueDepth: sensitive } as unknown as { queueDepth: number }),
    });
    expect(span).toBeDefined();
    trace.end(span, 'error');
    await expect.poll(async () => (await fs.readFile(input.output, 'utf8')).trim().split('\n').length).toBe(2);
    const raw = await fs.readFile(input.output, 'utf8');
    expect(raw).not.toContain(sensitive);
    const [begin, end] = raw.trim().split('\n').map((line) => JSON.parse(line));
    expect(Object.keys(begin).sort()).toEqual(['characters', 'directory', 'dropped', 'multiline', 'phase', 'pid', 'sequence', 'site', 'utc']);
    expect(end).toMatchObject({ phase: 'end', sequence: begin.sequence, outcome: 'error', durationMs: expect.any(Number) });
    expect((await fs.stat(input.output)).mode & 0o777).toBe(0o600);
    await fs.rename(input.marker, input.marker + '.disarmed');
    expect(trace.begin('delivery-effect')).toBeUndefined();
    await fs.rename(input.marker + '.disarmed', input.marker);
    expect(trace.begin('delivery-effect')).toBeUndefined();
    const error = new Error(sensitive);
    expect(() => traceStudioSync('tmux-literal', () => { throw error; })).toThrow(error);
  });

  it('expires and refuses a rearm after the serving process is replaced', async () => {
    const input = await fixture();
    const trace = await start(input);
    await arm(input, trace, { expiresAt: Date.now() + 150 });
    expect(trace.begin('message-outbox')).toBeDefined();
    await expect.poll(() => trace.begin('message-outbox')).toBeUndefined();
    internals(trace).stop();
    const second = await start(input);
    await internals(second).checkArm(); // the first boot's marker
    expect(second.begin('message-outbox')).toBeUndefined();
    await fs.rename(input.output, input.output + '.retained');
    await arm(input, second);
    expect(second.begin('message-outbox')).toBeUndefined(); // consumed build claim
  });

  it('bounds a burst and reserves disk bytes before admitting queued records', async () => {
    const input = await fixture();
    const trace = await start(input);
    await arm(input, trace);
    const state = internals(trace);
    for (let i = 0; i < 1_000; i++) trace.begin('tmux-enter');
    expect(state.queue.length).toBeLessThanOrEqual(128);
    expect(state.dropped).toBeGreaterThan(800);
    await expect.poll(() => state.queue.length).toBe(0);
    await expect.poll(async () => (await fs.stat(input.output)).size).toBe(state.bytes);
    expect(trace.begin('tmux-enter')).toBeDefined();
    await expect.poll(async () => (await fs.readFile(input.output, 'utf8')).trim().split('\n').some((line) => JSON.parse(line).dropped > 800)).toBe(true);

    const near = await fixture();
    const capped = await start(near);
    await arm(near, capped);
    await fs.truncate(near.output, cap - 4);
    internals(capped).bytes = cap - 4;
    expect(capped.begin('tmux-enter')).toBeUndefined();
    expect((await fs.stat(near.output)).size).toBe(cap - 4);
  });

  it('reports timed trace overhead and preserves the observed effect sequence', async () => {
    const input = await fixture();
    const trace = await start(input);
    async function sample() {
      const steps: string[] = [];
      const roundStart = performance.now();
      const timer = new Promise<number>((resolve) => setTimeout(() => resolve(performance.now() - roundStart), 0));
      for (let i = 0; i < 64; i++) {
        const span = trace.begin('delivery-effect', { characters: 20, multiline: true });
        steps.push('paste-open', 'literal', 'paste-close', 'enter', 'enter');
        trace.end(span, 'ok');
      }
      return { workMs: performance.now() - roundStart, timerMs: await timer, steps };
    }
    const off = await sample();
    await arm(input, trace);
    const on = await sample();
    expect(on.steps).toEqual(off.steps);
    console.log(JSON.stringify({
      studioTraceOverhead: {
        off: { workMs: off.workMs, timerMs: off.timerMs },
        on: { workMs: on.workMs, timerMs: on.timerMs },
        operations: 64,
      },
    }));
  });

  it('stops when the writer fails, without throwing from capture', async () => {
    const input = await fixture();
    const trace = await start(input);
    await arm(input, trace);
    await internals(trace).file.close();
    const events: string[] = [];
    const failure = new Error('synthetic-delivery-error');
    expect(() => trace.runSync('delivery-effect', () => {
      events.push('paste-open', 'literal');
      throw failure;
    })).toThrow(failure);
    await expect.poll(() => trace.begin('run-log-sweep')).toBeUndefined();
    expect(trace.runSync('delivery-effect', () => {
      events.push('next-operation');
      return 'original-result';
    })).toBe('original-result');
    expect(events).toEqual(['paste-open', 'literal', 'next-operation']);
  });
});
