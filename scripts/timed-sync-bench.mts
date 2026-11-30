/**
 * The cost of `timedSync` (docs/specs/timed-sync.md, Cost). Run from the repository root of a built checkout, with nothing else running:
 *   npm run build && node --experimental-strip-types scripts/timed-sync-bench.mts
 * Gate: the upper quartile of (on - bare) is at most 400 ns a call. Exit 0 = met, 1 = missed. The `write` arm is
 * reported and not gated. Its files stay in one folder under the system's temporary directory.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
// The built files: what ships. (Type stripping does not resolve the source's '.js' imports.)
import { SyncCallRecorder, timedSync } from '../dist/monitoring/SyncCallRecorder.js';

const GATE_NS = 400;
const ROUNDS = 15;
const CALLS = 1_000_000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timed-sync-bench-'));
let sink = 0;
const work = (i: number): number => i & 1;

function arm(name: 'bare' | 'off' | 'on'): number {
  const rec = name === 'on' ? new SyncCallRecorder({ projectDir: dir }).install() : null;
  const t0 = process.hrtime.bigint();
  if (name === 'bare') for (let i = 0; i < CALLS; i++) sink += work(i);
  else for (let i = 0; i < CALLS; i++) sink += timedSync('LeaseCoordinator.effectiveView', () => work(i));
  const ns = Number(process.hrtime.bigint() - t0) / CALLS;
  rec?.uninstall();
  return ns;
}
function shuffled<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}
const at = (xs: number[], q: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))]!;

async function write(wrapped: boolean): Promise<{ units: number; p99: number }> {
  const rec = wrapped ? new SyncCallRecorder({ projectDir: dir }).install() : null;
  const file = path.join(dir, 'f');
  const buf = Buffer.alloc(64 * 1024, 1);
  const h = monitorEventLoopDelay({ resolution: 10 });
  let units = 0; let stop = false;
  const workers = Array.from({ length: 20 }, async () => {
    while (!stop) { await fs.promises.stat(dir); await new Promise((r) => setImmediate(r)); units += 1; }
  });
  const save = (): void => { fs.writeFileSync(file, buf); };
  const timer = setInterval(() => { if (wrapped) timedSync('bench.write', save); else save(); }, 50);
  h.enable();
  await new Promise((r) => setTimeout(r, 4000));
  h.disable(); clearInterval(timer); stop = true;
  await Promise.all(workers);
  rec?.uninstall();
  return { units, p99: h.percentile(99) / 1e6 };
}

console.log(`node ${process.version} ${process.arch} load ${os.loadavg().map((x) => x.toFixed(2)).join(' ')}`);
for (const name of ['bare', 'off', 'on'] as const) arm(name); // warm-up, not counted
const got = { bare: [] as number[], off: [] as number[], on: [] as number[] };
for (let r = 0; r < ROUNDS; r++) for (const name of shuffled(['bare', 'off', 'on'] as const as unknown as Array<'bare' | 'off' | 'on'>)) got[name].push(arm(name));
for (const name of ['bare', 'off', 'on'] as const) console.log(`${name} ns/call median ${at(got[name], 0.5).toFixed(1)}`);
let q3 = Number.POSITIVE_INFINITY;
for (const name of ['off', 'on'] as const) {
  const d = got[name].map((x, i) => x - got.bare[i]!);
  console.log(`${name} - bare ns/call q1 ${at(d, 0.25).toFixed(1)} median ${at(d, 0.5).toFixed(1)} q3 ${at(d, 0.75).toFixed(1)}`);
  if (name === 'on') q3 = at(d, 0.75);
}
for (const wrapped of [false, true, true, false, false, true]) {
  const w = await write(wrapped);
  console.log(`write ${wrapped ? 'on  ' : 'bare'} units ${w.units} p99 ${w.p99.toFixed(1)} ms (reported, not gated)`);
}
console.log(`load ${os.loadavg().map((x) => x.toFixed(2)).join(' ')} sink ${sink > 0} gate ${GATE_NS} ns: ${q3 <= GATE_NS ? 'MET' : 'MISSED'} (q3 ${q3.toFixed(1)})`);
process.exitCode = q3 <= GATE_NS ? 0 : 1;
