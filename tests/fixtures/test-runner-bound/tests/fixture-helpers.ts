/**
 * Shared helpers for the test-runner-bound meta-verification fixture project
 * (spec docs/specs/test-runner-concurrency-bound.md §5 "Meta-verification").
 *
 * These run INSIDE spawned vitest worker processes. Everything is env-driven
 * so the same tiny fixture suite serves every meta scenario:
 *
 *  - FIXTURE_OUT_DIR    → each worker stamps its start time at module import
 *                         (the acquire-before-fanout instrumentation, §2.2 item 5).
 *  - FIXTURE_STAMP_DIR  → stamp.test.ts records a [start,end] execution window
 *                         (the K-roots serialization proof, §5 mass-admit regression).
 *  - FIXTURE_PROBE_DIR  → probe-N.test.ts files barrier-measure ACTUAL concurrent
 *                         worker count (the ≤4 clamp validations, §2.3/§2.5).
 *  - FIXTURE_NAME_OUT   → the name the system shows for this worker, and the one it reads itself.
 *
 * NOT part of the shipped product — fixture test data only.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Stamp this worker's first-seen time (called at module import of every fixture test). */
export function stampWorker(): void {
  const nameOut = process.env['FIXTURE_NAME_OUT'];
  if (nameOut) {
    const shown = execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(process.pid)], { encoding: 'utf-8' }).trim();
    fs.writeFileSync(nameOut, JSON.stringify({ shown, title: process.title, execArgv: process.execArgv }));
  }
  const dir = process.env['FIXTURE_OUT_DIR'];
  if (!dir) return;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, `worker-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`),
      JSON.stringify({ pid: process.pid, t: Date.now() }),
    );
  } catch {
    /* fixture instrumentation is best-effort */
  }
}

/**
 * Barrier-style concurrency probe. Each probe file records a start stamp,
 * then holds until it can see FIXTURE_PROBE_EXPECT start stamps (or a
 * deadline), then records its end stamp. Under a worker-pool clamp of C < N
 * probes, at most C probes can be concurrently inside their [start,end]
 * window (the (N-C+1)th start only appears after one of the first C ends) —
 * so the harness's max-overlap computation over the recorded intervals is a
 * MEASUREMENT of actual concurrent workers, not a flag assertion.
 */
/** How long a probe stays open after its barrier opens (see runProbe). */
export const PROBE_DWELL_MS = 150;

export async function runProbe(name: string): Promise<void> {
  const dir = process.env['FIXTURE_PROBE_DIR'];
  if (!dir) return; // probe not active for this scenario — trivial pass
  const expected = Number(process.env['FIXTURE_PROBE_EXPECT'] ?? '5');
  fs.mkdirSync(dir, { recursive: true });
  // First stamp wins ('wx'): if a probe file is ever run a second time in the same scenario,
  // the second pass finds all the start files already there and would overwrite a real window
  // with a zero-length one, turning the measurement into 0 (seen once, 2026-11-12, on a
  // saturated machine; not reproduced in five further runs).
  const stamp = (file: string): void => {
    try {
      fs.writeFileSync(path.join(dir, file), JSON.stringify({ name, t: Date.now(), pid: process.pid }), { flag: 'wx' });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  };
  stamp(`start-${name}.json`);
  const deadline = Date.now() + 4000;
  for (;;) {
    let starts = 0;
    try {
      starts = fs.readdirSync(dir).filter((f) => f.startsWith('start-')).length;
    } catch {
      /* transient read race — retry */
    }
    if (starts >= expected || Date.now() >= deadline) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  // Stay open for a moment after the barrier opens. The LAST probe to start sees every start
  // file at once; without this it stamped its end in the same millisecond as its start, a
  // zero-length window that the harness (ends before starts at equal timestamps) never counts
  // as open. Five workers that really ran together then measured as 4 (2026-11-13, PR 3053:
  // windows 52, 59, 59, 52 and 0 ms). The other probes poll every 50 ms, so their ends follow
  // within 50 ms of the last start: holding 150 ms keeps all of them open together. It does not
  // let a capped run look uncapped: a start that only appears after another probe ended still
  // begins after that end.
  await new Promise((r) => setTimeout(r, PROBE_DWELL_MS));
  stamp(`end-${name}.json`);
}
