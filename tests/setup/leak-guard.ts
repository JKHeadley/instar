/** TRIAL ONLY, never merged. Names every test file that leaves the process other than it found it. Loaded after the common set-up. */
import { afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const need = createRequire(import.meta.url);
const store = globalThis as unknown as { __leakGuardReal?: { Date: DateConstructor; timer: typeof setTimeout } };
store.__leakGuardReal ??= { Date: globalThis.Date, timer: globalThis.setTimeout };
const BUILTINS = ['fs', 'fs/promises', 'os', 'path', 'crypto', 'http', 'https', 'net', 'child_process', 'dns', 'timers'];
const own = (o: object) => new Map(Reflect.ownKeys(o).map((k) => { const d = Object.getOwnPropertyDescriptor(o, k); return [k, d?.value ?? d?.get] as const; }));
function state(): Map<string, unknown> {
  const m = new Map<string, unknown>();
  for (const [k, v] of Object.entries(process.env)) m.set(`environment ${k}`, v);
  for (const [k, v] of own(globalThis)) if (!/^__(vitest|leakGuard|coverage)/.test(String(k))) m.set(`global ${String(k)}`, v);
  for (const b of BUILTINS) for (const [k, v] of own(need(b) as object)) m.set(`node ${b}.${String(k)}`, v);
  for (const e of process.eventNames()) m.set(`listeners ${String(e)}`, process.listenerCount(e));
  for (const [n, p] of [['Array', Array.prototype], ['String', String.prototype], ['Object', Object.prototype], ['Promise', Promise.prototype], ['Date', store.__leakGuardReal!.Date.prototype]] as const) for (const [k, v] of own(p)) m.set(`prototype ${n}.${String(k)}`, v);
  m.set('folder', process.cwd());
  return m;
}
const before = state();
afterAll(({ filepath }) => {
  const now = state(); const left: string[] = [];
  for (const k of new Set([...before.keys(), ...now.keys()])) if (!Object.is(before.get(k), now.get(k))) left.push(k);
  if (Math.abs(Date.now() - (performance.timeOrigin + performance.now())) > 5000 || globalThis.Date !== store.__leakGuardReal!.Date || globalThis.setTimeout !== store.__leakGuardReal!.timer) left.push('time');
  const mocker = (globalThis as unknown as { __vitest_mocker__?: { getMockerRegistry(): { keys(): Iterable<string> } } }).__vitest_mocker__;
  for (const k of mocker?.getMockerRegistry().keys() ?? []) left.push(`mocked module ${path.basename(k)}`);
  if (left.length && process.env.MEASURE_LEAKS) fs.appendFileSync(process.env.MEASURE_LEAKS, `${JSON.stringify({ file: path.relative(process.cwd(), filepath ?? '?'), left })}\n`);
});
