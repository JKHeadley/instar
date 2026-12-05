import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChiefOfStaffDashboardJournal } from '../../src/core/ChiefOfStaffDashboardJournal.js';

const { launch } = vi.hoisted(() => ({ launch: vi.fn() }));
vi.mock('node:worker_threads', async () => {
  const { EventEmitter } = await import('node:events');
  return {
    Worker: class extends EventEmitter {
      terminate = vi.fn(async () => 1);
      unref = vi.fn();
      constructor(_url: URL, options: { workerData: { includeMomentum: boolean } }) {
        super();
        launch(this, options.workerData);
      }
    },
  };
});

interface TestWorker {
  emit(event: string, ...args: unknown[]): boolean;
  terminate: ReturnType<typeof vi.fn>;
}

function workerAt(index: number): TestWorker {
  return launch.mock.calls[index][0] as TestWorker;
}

function finish(worker: TestWorker, includeMomentum: boolean) {
  worker.emit('message', {
    unchanged: false, version: null,
    union: { complete: [], recent: [], momentumProjects: includeMomentum ? ['telegram:9'] : undefined },
  });
  worker.emit('exit', 0);
}

beforeEach(() => launch.mockClear());
afterEach(() => vi.useRealTimers());

describe('Chief of Staff dashboard worker lifecycle', () => {
  it('shares a matching read and waits for exit before switching Momentum mode', async () => {
    const reader = new ChiefOfStaffDashboardJournal({ stateDir: '/unused', machineId: 'test' });
    const first = reader.read(false);
    expect(reader.read(false)).toBe(first);
    const afterEnable = reader.read(true);
    expect(launch).toHaveBeenCalledTimes(1);
    finish(workerAt(0), false);
    expect((await first).momentumProjects).toBeUndefined();
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(2));
    expect(launch.mock.calls[1][1]).toMatchObject({ includeMomentum: true });
    finish(workerAt(1), true);
    expect((await afterEnable).momentumProjects).toEqual(['telegram:9']);
  });

  it('holds the slot from timeout until the previous worker exits', async () => {
    vi.useFakeTimers();
    const reader = new ChiefOfStaffDashboardJournal({ stateDir: '/unused', machineId: 'test' });
    const beforeTimeout = reader.read();
    const failed = expect(beforeTimeout).rejects.toThrow('timed out');
    const queued = expect(reader.read(true)).rejects.toThrow(/timed out|still stopping/);
    await vi.advanceTimersByTimeAsync(10_000);
    await Promise.all([failed, queued]);
    expect(workerAt(0).terminate).toHaveBeenCalledTimes(1);
    await expect(reader.read()).rejects.toThrow('still stopping');
    expect(launch).toHaveBeenCalledTimes(1);

    workerAt(0).emit('exit', 1);
    const retry = reader.read();
    expect(launch).toHaveBeenCalledTimes(2);
    finish(workerAt(1), false);
    expect((await retry).complete).toEqual([]);
  });
});
