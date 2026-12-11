# Side-Effects Review — Host load readings in the Local Verify run log

**Version / slug:** `lane-load-telemetry`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: slow Local Verify lanes cannot be attributed to host load, memory, swap or the agent server — surface: the run log's load sample and new step-load events, and phase timing in the recovery tests' JSON report`

Tier 1, logging-only, reversible code change. Scope confirmed by the test-line owner. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`runLoadSample.ts` gains `sampleHostNow`, which reads host available memory, swap in use and the agent server's resident memory, each through an injected reader with a 2 second cap and a null result on any failure. The existing run-load sample fills those three previously always-null fields. The orchestrator's `exec` helper logs a `step-load` event (with a `sampledAt` time) at the start and end of each lane part, the unit, integration-N and e2e-N vitest processes, through a new optional `sampleHost` seam; the real seam adds the one-minute load average. Lane parts are marked by an explicit flag from the single lane call site (`runPart`); npm-ci and build-lint are not sampled. The server's pid comes from the machine agent registry, because the verify child is neither the server nor, under the performance-cores launchd job, the server's child. A small test helper writes setup and body time onto the Vitest task meta in two recovery integration test files; Vitest 2.1.9's JSON reporter copies task meta into each assertion result.

## Decision-point inventory

- `createRunLoadSampler` emit — modify — write the sample after an optional host reading resolves; without the reader the sample is written exactly as before.
- Orchestrator `exec` helper — modify — for lane parts only (explicit flag from `runPart`), start a host reading before and after the part without awaiting it; no change to the step's arguments, deadline or result.
- `realSeams` — add — the real `sampleHost` seam.
- Two recovery integration test files — modify — timing calls at the start and end of beforeEach and the start of afterEach.

## 1. Over-block

Nothing is blocked. No new refusal, hold or gate. A reading that fails or times out writes nulls.

## 2. Under-block

A server that is not in the agent registry, or whose registry entry is stale, reads as null server memory; the other readings are unaffected. A server whose recorded pid was reused by another process would report that process's memory; the registry marks dead pids stale on each read by the server, which keeps this window small. The readings explain but do not decide anything, so a wrong reading cannot change a verdict.

## 3. Level-of-abstraction fit

The readings live beside the existing run-load sampler, which already owns host diagnostics for a run. The orchestrator reaches them only through its seam list, as it does every other process and file read, so unit tests use fakes.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

The readings are log lines only. Nothing reads them to decide anything in this change.

## 4b. Judgment-point check

No judgment point is added. Parsing is fixed-format text parsing with a null result for anything unexpected.

## 5. Interactions

- On macOS each reading starts three short processes (vm_stat, sysctl, ps), and each step takes two readings, so six per lane part (about a dozen lane parts in a full run); each is capped at 2 seconds and runs asynchronously alongside the part. Short steps (npm-ci, build-lint) are not sampled, so the readings stay few and do not pile up on the steps they would measure. The verify child is not the server, so the server's event loop is untouched.
- These processes are not added to the run's own pid set, so the foreign-suite check and the leftover reaper treat them as before; they do not point into the run's folders.
- The run child sets an exit code rather than exiting, so a reading still in flight at the end of a run completes and is logged.
- The verifier version changes because `runLoadSample.ts` and its new import, `AgentRegistryPaths.ts`, are in the verifier's import graph. This is the normal effect of any verifier change.
- The recovery test timing adds two clock reads per test and a meta field; the tests' assertions, timeouts and order are untouched.

## 6. External surfaces

The Local Verify run log gains `step-load` events and filled host fields in `run-load-sample`. The Vitest JSON report for the two recovery files gains `meta.phaseTiming` on each test. No network call, URL, token, user notice or endpoint is added. The registry file is only read.

## 7. Multi-machine posture

Machine-local by design: each machine's verify child reads its own host and its own agent server. Nothing is shared or replicated.

## 8. Rollback cost

Revert the code and ship the normal patch update. No state, migration or configuration is involved.

## Conclusion

The change adds host and server memory readings and per-lane-part load lines to the Local Verify run log, and setup versus body timing to two slow integration tests, without changing what runs, when, or how a verdict is reached. It is ready for independent review; tests have been written but not run by this author.

## Screen

Screen by Turns on this exact code tree, alone (verifier class): whole tests/unit/localVerify folder, tests/unit/phaseTiming.test.ts, tests/integration/recovery-installation-lifecycle.test.ts, tests/integration/recovery-installation-update-lifecycle.test.ts, lint, tsc, no-silent-fallbacks.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 7af54134-69a8-4fd7-a1ee-05e33f9cef7b, harm-only, one round: "The corrected explicit lane-part flag avoids load from preflight steps, and sampledAt makes asynchronous readings attributable. The metrics are diagnostic only; read failures stay null and do not affect the verdict. I found no further harm in the bounded host reads or task-meta timing changes."
