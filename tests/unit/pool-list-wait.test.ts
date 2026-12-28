import { afterEach, expect, it, vi } from 'vitest';
import { poolList } from '../../src/server/poolListRead.js';

afterEach(() => { vi.useRealTimers(); });

it('uses the requested first-page wait but gives a saved page only half a second', async () => {
  vi.useFakeTimers();
  const begin = poolList<string>(5000);
  const mark = vi.fn();
  const read = (load: () => Promise<string>) =>
    begin([{ machineId: 'peer' }]).read('peer', '/items', load, mark);

  const answer = vi.fn();
  const cold = read(() => new Promise<string>(() => {})).then(answer);
  await vi.advanceTimersByTimeAsync(4999);
  expect(answer).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(answer).toHaveBeenCalledWith(undefined);
  expect(mark).toHaveBeenCalledWith('timeout');
  await cold;

  begin.forget('peer');
  await expect(read(async () => 'saved')).resolves.toBe('saved');
  answer.mockClear();
  const warm = read(() => new Promise<string>(() => {})).then(answer);
  await vi.advanceTimersByTimeAsync(499);
  expect(answer).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(answer).toHaveBeenCalledWith('saved');
  await warm;
});
