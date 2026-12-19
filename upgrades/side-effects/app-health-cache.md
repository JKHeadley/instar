# App Storage Diagnostics

**Change class:** correction — corrects: observed: a Studio health request occupied the event loop for 6907 ms while the handler performed synchronous storage checks — surface: the health endpoint and its app storage diagnostics

## Summary

The authenticated health route used to walk conversation and media directories on the main thread. A separate process measured 220 synchronous file checks and 156 directory reads on one Studio inventory. The event loop recorded a 6.907 second health request during contention. The records do not establish how much of that time each component consumed.

## Decision points

The router shares one pending read per service and component. It schedules asynchronous reads on demand after 30 seconds and retries failures after five seconds. Callers share one 250 millisecond wait per refresh. A stalled read retains no new listener after that deadline. A failed metadata batch drains all outstanding calls before allowing another attempt. A reading expires after two minutes. Each retained sample includes its original timestamp. Missing data stays absent. The old synchronous API stays available to callers outside the route.

## Self-action

No files are written. No timers persist between requests. The stores collect sizes and counts only. The media service uses the same inventory to count files held on one machine. It does not publish that inventory to other machines.

## Signal vs authority

Only authenticated diagnostics use these observations. Authentication, health verdicts, storage limits, admissions and replication decisions remain independent of the cached numbers. A failed diagnostic cannot confer permission.

## Interactions

A slow directory can leave that component unavailable. Other components still return. Concurrent writes can change counts during sampling. Database summaries still run locally. Per-component timings provide evidence for any remaining synchronous delay.

## External surfaces

Authenticated callers see sample times and component durations. Anonymous callers receive neither. Pool requests continue to merge peer replies and expose missing machines.

## Multi-machine posture

Each process measures its own storage. The cache is local, ephemeral and keyed by service instance. There is no new shared state or upgrade step.

## Rollback cost

Revert this change and restart through the usual release path. No data migration or cleanup is needed.

## Seen before

Searched: Git history for health changes in src/server/routes.ts and the history of src/core/AppMediaStore.ts through d7e9249a.
Found: 2026-12-04, #4245 (727f0c55fd) moved job health reads off the request thread and shared the results.
Differs: This correction covers conversation and media files. A slow count can expire without changing the server's live readiness decision.
