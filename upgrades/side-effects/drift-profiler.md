# Side-Effects Review — drift profiler: name the callbacks that freeze the event loop

**Version / slug:** `drift-profiler`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `Engine Feature Optimization's independent helper (CMT-127, for Identity); merge waits for its CONCUR (Chief of Staff 10cfdad3)`

## Summary of the change

Agent servers on three Macs (the Studio, the M5 and the Laptop) freeze: the Node event loop blocks for 8 to 64 s at low CPU, inside timer callbacks doing synchronous child spawns and synchronous file calls. `SleepWakeDetector` sees the gaps as drift, but nothing names the JavaScript caller. V8's CPU profiler is ruled out, even in-process, because it samples with SIGPROF, and profiling the live server crashed it before (onnxruntime SME2 + SIGPROF, recorded in `BootSlowCallbackAttributor.ts`). A loopback inspector port is ruled out because any local account could attach.

This change reuses the boot attributor's async_hooks method instead: no signals, no sampler, no port. On a drift of at least 5 s, `DriftProfiler` (new, `src/monitoring/DriftProfiler.ts`) starts one fresh `BootSlowCallbackAttributor` for a 60 s window. It disarms that attributor's own end timer and log, then stops it itself and appends one JSON line to `logs/drift-profiles.jsonl`. The line lists each callback that held the loop for at least 1 s: its resource type, duration, time and scheduling stack, with paths shortened. The freezes recur every few seconds on an affected machine, so the window after one drift catches the next blocks.

Other files:
- `src/core/SleepWakeDetector.ts`: a new additive `drift` event, emitted once per drift in every branch after the existing logs and events, which are unchanged.
- `src/commands/server.ts`: one wiring call, `wireDriftProfiler(sleepWakeDetector, config)`, before the detector starts.
- `src/core/types.ts`: the config type.
- `src/core/devGatedFeatures.ts` and `src/data/feature-ladders.json`: registration of the dev-gated switch `monitoring.driftProfiler.enabled` (on for development agents, off for the fleet; an explicit false wins).
- Tests: `tests/unit/DriftProfiler.test.ts` and new cases in `tests/unit/SleepWakeDetector.test.ts`.

Tier 1. Size: about 9 files, about 330 lines of source and 220 of tests. Effort: one helper build pass, then one rework by me. The first version used the V8 CPU profiler; the helper flagged the SIGPROF crash record, so I switched to async_hooks before any commit.

## Decision-point inventory

- `SleepWakeDetector` drift branches — pass-through — a new `drift` event is emitted; classification and existing events are unchanged.
- `DriftProfiler.onDrift` — add — opens a window when drift is at least the threshold, no window is open and the cooldown has passed. Observation only.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface — under-block not applicable. Known blind spots (they limit what it names, they don't block anything):
- A window opens after a drift is detected, so it names the NEXT blocks in the window, not the one that triggered it. That only helps where freezes repeat, which is the observed pattern.
- Promise continuations have no scheduling stack of their own: the attributor names their chain's anchor when it can, otherwise null. Timer, immediate and I/O callbacks, the observed case, get their own stack.

## 3. Level-of-abstraction fit

Right layer. It is a detector-side signal next to `SleepWakeDetector`, and it reuses the existing attributor primitive rather than re-implementing callback timing. It feeds nothing that acts; a person or a later fix reads its file.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

It never restarts, blocks, kills or alerts. Every error is caught and logged once.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The thresholds only decide when to observe.

## 5. Interactions

- **Shadowing / double-fire:** the boot attributor and a drift window can both be armed at boot. Two async hooks coexist (each is independent and observation-only).
- **Races:** one window at a time (a running promise guards it). A 10-minute cooldown is measured from window start. The file is trimmed atomically (temp file, then rename).
- **Cost:** while a window is open, async_hooks runs on every callback and captures a stack at init for non-promise resources (timers, immediates, I/O). This is the same cost the boot attributor already pays for 120 s at every boot on dev agents, bounded here to 60 s at most every 10 minutes, with `maxTracked` and `maxReports` caps from the attributor.
- **Feedback loops:** none. It doesn't act on what it measures.
- **Detector:** the new `drift` event is emitted after each branch's existing work; a throwing listener is caught inside the detector.

## 6. External surfaces

- A new file, `logs/drift-profiles.jsonl`, at most 200 lines of at most 16 KB each. It holds resource types, durations, and scheduling stacks with function names, shortened paths and line numbers only: no arguments, no values, no file contents.
- One boot log line when enabled: "DriftProfiler enabled (…)". Evidence rows in `logs/feature-evidence.jsonl` (`fired` and `error`), for the ladder.
- No operator-facing actions, no network, no port.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — a background diagnostic that writes a log file; nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: an event-loop freeze is a property of one process on one host, so each machine records its own windows in its own `logs/drift-profiles.jsonl`. No replication, no user-facing notices, no URLs, no durable state beyond the bounded local file, no status-surface change.

## 8. Rollback cost

Turn it off with `monitoring.driftProfiler.enabled: false` (read at boot), or revert the commit and ship the next patch. The leftover file can be deleted at any time. No migration.

---

## Second-pass review

Required by the Chief of Staff before merge (10cfdad3: merges on green plus CONCUR). Engine Feature Optimization's independent read-only helper reviews the pushed exact head for its bounds, the privacy of what it writes, and its event-loop effect. Its verdict is appended here before merge.
