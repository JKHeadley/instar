// This worker runs only in the retry-boundary fixture. Each test owns its clock.
// Zero means real time during startup and the first send. Timers stay real.
import { workerData } from 'node:worker_threads';

const clock = new BigInt64Array(workerData.options.retryClock);
const wallNow = Date.now;
Date.now = () => Number(Atomics.load(clock, 0)) || wallNow();
await import('../../src/messaging/telegram-origin/OriginStore.worker.js');
