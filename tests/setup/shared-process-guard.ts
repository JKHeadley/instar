/**
 * Loaded for every unit test file, active only while files share a process (src/localVerify/sharedProcess.ts).
 * After each file it puts back what the program keeps in the process itself, and names a file that leaves
 * anything else changed: the environment, the clock, a global, a function of node, a listener, a mocked module.
 */
import { afterAll } from 'vitest';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const out = process.env.LOCAL_VERIFY_SHARED_LEAKS_FILE;
if (out) {
  const need = createRequire(import.meta.url);
  const keep = globalThis as unknown as { __sharedProcessReal?: { Date: DateConstructor; timer: typeof setTimeout } };
  const real = (keep.__sharedProcessReal ??= { Date: globalThis.Date, timer: globalThis.setTimeout });
  const nodeParts = ['fs', 'fs/promises', 'os', 'path', 'crypto', 'http', 'https', 'net', 'child_process', 'dns', 'timers'];
  // Libraries that stay loaded in the process put these there once, for good.
  const libraries = /^(global __zod_\w+|global Symbol\(graceful-fs\.\w+\)|node fs\.Symbol\(graceful-fs\.\w+\)|node fs\.close(Sync)?|listeners SIG\w+)$/;
  const own = (o: object) => Reflect.ownKeys(o).map((k) => {
    const d = Object.getOwnPropertyDescriptor(o, k);
    return [k, d?.value ?? d?.get] as const;
  });
  const state = (): Map<string, unknown> => {
    const m = new Map<string, unknown>([['folder', process.cwd()]]);
    for (const [k, v] of Object.entries(process.env)) m.set(`environment ${k}`, v);
    for (const [k, v] of own(globalThis)) if (!/^__(vitest|sharedProcess|coverage)/.test(String(k))) m.set(`global ${String(k)}`, v);
    for (const b of nodeParts) for (const [k, v] of own(need(b) as object)) m.set(`node ${b}.${String(k)}`, v);
    for (const e of process.eventNames()) m.set(`listeners ${String(e)}`, process.listenerCount(e));
    for (const p of [Array, String, Object, Promise, real.Date]) for (const [k, v] of own(p.prototype)) m.set(`prototype ${p.name}.${String(k)}`, v);
    return m;
  };
  const before = state();
  const symbols = new Set(Object.getOwnPropertySymbols(globalThis));
  afterAll(({ filepath }) => {
    // Every file loads the program anew, so what an earlier copy kept under its own symbol goes with that copy.
    for (const s of Object.getOwnPropertySymbols(globalThis)) {
      if (!symbols.has(s) && s.description?.startsWith('instar.')) Reflect.deleteProperty(globalThis, s);
    }
    const now = state();
    const left = [...new Set([...before.keys(), ...now.keys()])].filter((k) => !Object.is(before.get(k), now.get(k)) && !libraries.test(k));
    if (Math.abs(Date.now() - (performance.timeOrigin + performance.now())) > 5000 || globalThis.Date !== real.Date || globalThis.setTimeout !== real.timer) left.push('the clock');
    const mocker = (globalThis as unknown as { __vitest_mocker__?: { getMockerRegistry(): { keys(): Iterable<string> } } }).__vitest_mocker__;
    for (const k of mocker?.getMockerRegistry().keys() ?? []) left.push(`mocked ${path.basename(k)}`);
    if (left.length) fs.appendFileSync(out, `${JSON.stringify({ file: path.relative(process.cwd(), filepath ?? '').split(path.sep).join('/'), left })}\n`);
  });
}
