import { spawnSync } from 'node:child_process';
import { waitDeadlineMs } from './loadScale.js';

/**
 * Runs a freshly written fixture program once before a test times its calls to it. On macOS the FIRST launch of a
 * newly written program is much slower than later ones (the 20 Dec first-launch-waits change measured 128-277 ms
 * against 25-27 ms on a quiet Studio, and over 10 s on a busy one), so this moves that cost out of the timed call.
 * The run gets the argument 'fixture-warm' and empty stdin; a fixture using this exits on that argument before it
 * logs or reads anything, so the run leaves no trace.
 * It is not a retry and changes no deadline or assertion: if this run is slow or fails, the timed call simply starts
 * cold, as it did before. Use it only where the first launch is not the behaviour under test.
 */
export function warmFixtureProgram(file: string): void {
  spawnSync(file, ['fixture-warm'], { input: '', stdio: ['pipe', 'ignore', 'ignore'], timeout: waitDeadlineMs(2_000) });
}
