# Side-effects review — the lifeline waits out a starved box while a local-verify run is in flight

**Date:** 2026-12-11
**Author:** Echo, Echo Bugs

**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the Studio lifeline force-restarted an alive, CPU-starved server every ~17 min from 11:05 PT 11 Dec while the lead's own main verify ran; each restart cancelled the run and cured nothing — surface: ServerSupervisor CPU-starvation restart defer

## Summary

ServerSupervisor.deferRestartForCpuStarvation keeps its sampling unchanged. The hard cap used to be a fixed 30 checks. It now comes from starvedRestartCap(): 270 when localVerifyRunInFlight() is true, and 30 otherwise. The default localVerifyRunInFlight reads <stateDir>/state/local-verify/inflight.json, the file LocalVerifyService writes at run start and clears at run end, and checks its pid with kill(pid, 0). A missing file, unparseable JSON, a bad pid, a dead pid or any throw reads as false, which keeps the 30-check cap. The deferral log line now prints the cap in force. The in-flight sync-op defer keeps its 30-check cap.

## 1. Over-block (restarts held that should happen)

Only with both conditions: the box is starved (the existing sustained load-ratio verdict) and a local-verify run's recorded pid is alive. A server that is truly hung in that state restarts up to 40 minutes later than before. A dead server process still restarts at once; that path never reaches the defer. A stale inflight.json whose pid has been reused by an unrelated process could extend the wait in the starved case only, and the 270-check cap still bounds it.

## 2. Under-block

None. Every case that restarted before still restarts, at the same check count, unless both conditions hold.

## 3. Other readers

The supervisor only reads inflight.json and never writes it. No change to LocalVerifyService.

## 4. External surfaces and data

None. No network, no secret. The file holds a PR number, SHAs, a token and a pid.

## 5. Rollback

Revert the commit. No config, migration or state file is involved.

## Class-Closure Declaration

Not applicable to unbounded-self-action: no restart, retry, spawn or notify path is added. An existing bounded restart is deferred longer under one measured condition, and it is still bounded (270 checks).

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 ~11:58 PT: CONCUR. Checked: with no run in flight the rewrite is equivalent for every input (NaN included), sampling still runs first on every call and the CPU defer stays the left operand; the supervisor's stateDir (TelegramLifeline projectConfig.stateDir) is the same directory LocalVerifyService writes state/local-verify/inflight.json under, and the pid is null until the run starts; a stale or reused pid is bounded by the 270-check cap and a foreign-user pid reads as no run; existing tests build the supervisor with no stateDir, so a real inflight.json cannot reach them; a dead server still restarts at once; the 40-minute cost is stated.
