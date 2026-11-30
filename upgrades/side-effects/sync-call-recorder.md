# Side-Effects Review — record slow synchronous child processes

**Version / slug:** `sync-call-recorder`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `Engine Feature Optimization (re-read requested by the Chief of Staff, 1be22e3b); merge on green plus CONCUR`

## Summary of the change

Agent servers on the Studio, the M5 and the Laptop freeze for 8 to 64 s at low CPU. The Laptop's native samples show the main thread inside `SyncProcessRunner::Spawn` under timer callbacks, and the Studio's supervisor saw a synchronous-op marker in flight at a restart. Nothing names which child or which caller, and only 118 of the 473 synchronous spawn call sites in `src/` go through `withSyncOp`.

This change wraps `child_process.execFileSync`, `spawnSync` and `execSync` once, as the first thing in `startServer`, and publishes the wrappers to every ES-module importer with `module.syncBuiltinESMExports()`. A test proves that a named ESM import sees them. Each call gets two monotonic clock reads. A call of at least 250 ms is recorded as one JSON line in `logs/sync-calls.jsonl`: the function, the command's basename, the duration, and the caller's function name, file basename and line. A stack is captured only for such slow calls.

Bounds:
- at most 60 records per minute (the rest are counted, and the count rides on the next record);
- writes are asynchronous;
- the file is trimmed to its last 500 lines every 100 writes.

Never recorded: arguments, the full command line, paths, the environment or output.

It replaces #4158's async_hooks window, which Engine measured at 2.3 to 2.8 times slower on a busy loop and which could not name promise-held or sync-spawn stalls. It also adds the Chief of Staff's warning to `instar dev:profile-node`: it can crash a live server (SIGPROF plus onnxruntime) and leaves an inspector port open.

Files:
- `src/monitoring/SyncCallRecorder.ts` (new);
- `src/commands/server.ts` (one import, one call);
- `src/cli.ts` (the dev:profile-node description);
- `src/data/awareness/sync-call-recorder.md` (new feature note);
- `tests/unit/SyncCallRecorder.test.ts` (new).

Tier 1. Size: 5 files, about 190 lines of source and 120 of tests. Effort: one build, two bugs found by its own tests and fixed (caller frames from files named like the module; quoted execSync paths with spaces).

## Decision-point inventory

No decision point. The wrapper never changes arguments, results, errors or exceptions (tested). It only reads the clock.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface. Not covered:
- asynchronous `spawn` and `exec`, which don't block the loop;
- synchronous fs calls, which the Chief asked to add only if measured as free. That's left for a follow-up measurement, because fs calls are far more frequent than spawns and the wrapper costs about 39 ns each;
- calls before `startServer` runs (CLI-only paths);
- a long synchronous JavaScript function with no child process.

## 3. Level-of-abstraction fit

The lowest common point: every synchronous spawn, wrapped or not, goes through these three functions. That is better than labelling 355 more call sites one by one. `withSyncOp` and #4122's blocking log stay as they are. This adds the missing caller-level detail across all callers, including the 75% outside `withSyncOp`.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The 250 ms threshold only decides what to write down.

## 5. Interactions

- **Measured cost** (M5, through the heavy-work wrapper, two rounds each): the wrapper's own cost is about 39 ns per call, against 0.9 ns unwrapped. Per-spawn time was 1.96 and 1.67 ms off, 1.94 and 2.00 ms on, within this machine's variation; a spawn itself costs about 1.7 to 2.0 ms. Event-loop delay p99 was 1.3 to 1.5 ms both off and on.
- **Shadowing:** `withSyncOp`, the in-flight marker and #4122's log still run inside the same calls. Their timing includes the wrapper's 39 ns.
- **Libraries:** code that captured the original function before boot, such as a module evaluated earlier and holding `require('child_process').execFileSync` in a local variable, keeps the unwrapped original. That only means it isn't measured.
- **Errors:** a recording fault is caught and counted; the call's own result or exception is returned unchanged (tested).

## 6. External surfaces

- A new local file, `logs/sync-calls.jsonl` (at most 500 lines). It holds command basenames, durations and caller function, file and line only.
- A new feature note that tells agents to read it during a freeze, and not to run dev:profile-node on a live server.
- No network, no port, no operator action.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — a background diagnostic log; nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a synchronous spawn blocks one process on one host, so each machine records its own file. No replication, no notices, no URLs, no status-surface change.

## 8. Rollback cost

Set `monitoring.syncCallRecorder.enabled: false` (read at boot), or revert and ship the next patch. The log file can be deleted at any time. No migration.

---

## Second-pass review

Required before merge by the Chief of Staff: Engine re-reads.

Round 1 (Engine plus an independent read-only reviewer, head d780cc1ba): CONCERN on two blocking points, cost confirmed fine. Engine's own workload, alternating off and on, gave no measurable difference (event-loop p99 11.5 to 12.4 ms either way), and return values, errors, execSync with encoding and spawnSync ENOENT were identical with it on and off.
1. Environment prefix leak: `TOKEN=abc123 git push` was logged as `TOKEN=abc123`. Fixed, using the Chief of Staff's allowlist rule. Only a plain program name (letters, digits, `._+-`, at most 64) is ever written, otherwise `other`. For execSync, leading NAME=value words and prefix words such as env, sudo, exec and nohup (with their -options) are skipped. For `sh|bash|zsh|dash -c '<script>'`, the script's own first command is written as `sh>git`. Quotes inside a word (B="two words") are tokenized correctly. Tests cover each case, and that no secret value ever appears.
2. Double wrap across instances: fixed with a module-level guard. The real module is wrapped at most once per process, whichever instance asks; installSyncCallRecorder returns the installed recorder; a non-installed instance's uninstall restores nothing. Tested.
Also fixed: the stack read sits in its own try, so a throwing stack formatter can't replace a call's result. Writes are now serialized, because a real-file test showed a concurrent trim could drop an appended line. New tests: enabled false leaves the real functions identical; a missing logs/ is created; trimming keeps the newest lines.

Round 2 (Engine plus the reviewer, head b3de50c38): the double-wrap fix and the smaller fixes hold. One blocking point remained: the value of an option after a prefix word was still logged as the program (`sudo -u admin touch x` gave `admin`, `env -u SECRET_VAR tool` gave `SECRET_VAR`), and token-shaped first words passed the plain-name pattern. Fixed by the Chief of Staff's rule (b3627b87): no parsing at all. A program name is written only if it is in `KNOWN_PROGRAMS`, a fixed list built from the literal and path-variable first arguments of this codebase's execFileSync and spawnSync calls; anything else is `other`, and every execSync shell string is `sh`. The caller's function and line still name the site. The reviewer's sturdier guard is added too: every wrapper carries a `Symbol.for` marker, so a second loaded copy of the module (dist plus src, or two bundles) never wraps an already wrapped function. Tests: each of Engine's strings gives `sh`; fake token-shaped program names give `other`; a second instance on the same target leaves the first wrapper in place.
