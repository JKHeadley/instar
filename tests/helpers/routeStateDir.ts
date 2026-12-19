import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';
import { getCurrentTest } from 'vitest/suite';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const roots = new WeakMap<object, string>();
const prefix = 'instar-route-state-';

/** Own exactly the directory we created. Never sweep the shared temp parent. */
export function createRouteStateRoot() {
  const parent = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(parent, prefix));
  const original = fs.lstatSync(dir, { bigint: true });
  const uid = process.getuid?.();
  let closed = false;
  return {
    dir,
    close() {
      if (closed) return;
      const actual = fs.lstatSync(dir, { bigint: true, throwIfNoEntry: false });
      if (!actual) { closed = true; return; }
      if (path.dirname(dir) !== parent || !/^instar-route-state-[A-Za-z0-9]{6}$/.test(path.basename(dir))
          || fs.realpathSync(dir) !== dir || !actual.isDirectory() || !original.isDirectory()
          || (uid !== undefined && (BigInt(uid) !== actual.uid || process.getuid?.() !== uid))
          || (uid === undefined && process.platform !== 'win32')
          || original.uid !== actual.uid || original.dev !== actual.dev || original.ino !== actual.ino) {
        throw new Error('Refusing to remove a displaced route fixture');
      }
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'routeStateDir fixture cleanup' });
      closed = true;
    },
  };
}

/** All context and config reads in one serial test share the same private state.
 * Vitest runs onTestFinished after afterEach has closed the test servers. */
export function routeStateDir(): string {
  const test = getCurrentTest();
  if (!test || test.concurrent) throw new Error('Use routeStateDir inside a serial test or its beforeEach');
  const existing = roots.get(test);
  if (existing) return existing;
  const root = createRouteStateRoot();
  roots.set(test, root.dir);
  onTestFinished(() => {
    roots.delete(test);
    root.close();
  });
  return root.dir;
}
