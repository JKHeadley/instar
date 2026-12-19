# Faster Health Checks

**Change class:** correction — corrects: observed: a Studio health request occupied the event loop for 6907 ms while the handler performed synchronous storage checks — surface: the health endpoint and its app storage diagnostics

When a monitor asks how the server is doing, counting files can slow down everyone using it. The server now counts conversation and media files in the background and shares recent counts. The first request can wait a quarter of a second for them. If a count is unavailable, the server can still reply.

The server still checks readiness on each request. Only signed-in monitors can see the extra details and when they were measured.

## Seen before

Searched: Git history for health changes in src/server/routes.ts and the history of src/core/AppMediaStore.ts through d7e9249a.
Found: 2026-12-04, #4245 (727f0c55fd) moved job health reads off the request thread and shared the results.
Differs: This correction covers conversation and media files. A slow count can expire without changing the server's live readiness decision.
