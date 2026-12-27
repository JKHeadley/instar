'use strict';
// Loaded before a test worker of a counted Local Verify run (test-runner-bound.config-eval.ts).
// The test runner names each worker (`node (vitest 3)`). On a Mac in the desktop session, Node then
// enters the worker in the system's list of running apps, and every program that watches that list
// walks through all entries each time a worker comes or goes: during a run about 0.8 of a core of the
// test machine with no browser open, 2.7 with one (2026-12-26). The name stays readable and writable
// here; it is only no longer passed on to the system. A getter and a setter are needed: Node still
// passes on a plain value.
// Whatever fails here, the worker runs on and is named as before.
try {
  let title = process.title;
  Object.defineProperty(process, 'title', {
    get: () => title,
    set: (value) => { title = String(value); },
    enumerable: true,
    configurable: true,
  });
  // Only for the worker itself: a program that a test forks takes over process.execArgv.
  const at = process.execArgv.indexOf(__filename);
  if (at > 0) process.execArgv.splice(at - 1, 2);
} catch { /* the name goes to the system as before */ }
