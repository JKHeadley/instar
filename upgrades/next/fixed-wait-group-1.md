<!-- bump: patch -->
## What Changed
52 test files stop sleeping for a fixed time and wait for the condition the next assertion checks instead, using the shared waitFor helper (tests/helpers/setup.ts), whose deadline already stretches with machine load. Where a wait is the scenario itself (letting real time pass to prove nothing happens, a stub that plays a slow call, a real lease or idle timeout), the wait stays and carries the ratchet's `// fixed-wait-ok: <reason>` marker on the same line. Waits whose purpose could not be told from the file stay unchanged. The fixed-wait ratchet baseline (tests/unit/test-fixed-wait-ratchet.baseline.json) is lowered to the new counts, so the gain cannot slip back: 552 counted fixed waits become 337.

## Why
A fixed sleep loses its race on a loaded machine, the test goes red, and the full run needs a retry; a retried run cannot set the no-retry baseline that merges are measured against. Twelve of 29 green main runs since 9 December needed a retry.

## What Stays the Same
Production code is unchanged. No assertion is removed or weakened, no test timeout is changed, and no file outside the 52 test files and the baseline is touched.

## What to Tell Your User
Nothing needs telling. This is an internal test reliability change.

## Summary of New Capabilities
No new capability.

## Evidence
Per-file counts before and after are in the baseline diff. Helper summaries record the per-file split between waits replaced by waitFor, waits marked fixed-wait-ok with a one-line reason, and waits left unchanged. Five drafted files were dropped at review (input-guard-e2e, OfflineQueueE2E, job-supervision-joined-test-agent, app-voice-transcript-event: observation windows before exact-count assertions; RelayE2E: the replacement condition was already true synchronously). The change was screened 10 times on the Mini before landing (see the side-effects file).
