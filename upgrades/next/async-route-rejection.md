<!-- bump: patch -->

## What Changed

A malformed request can no longer stop the agent's server. Before, when an async route handler threw (for example a session-start request that arrived with no body), the error went unhandled and the server's crash policy stopped the whole process. Every async route now passes such an error to the server's normal error handling: the caller gets a plain 500 with no internal detail, and the server keeps running. The session-start route also refuses a request without a JSON object body with a clear 400.

## What to Tell Your User

The agent's server no longer restarts because one bad request reached it. On 29 November one such request restarted the Mac Studio's server, interrupting work for about three minutes; that can no longer happen.

## Summary of New Capabilities

None. A fix inside the existing server.

## Evidence

Reproduction: the Mac Studio's server log on 2026-11-29 at 17:11:28Z shows `FATAL unhandledRejection 'Cannot destructure property name of req.body as it is undefined'` from POST /sessions/spawn, followed by a restart (ready about 09:14 PT). The new test posts a spawn request with no body to the real session routes: before the fix the route threw; after, it answers 400, and a following valid spawn answers 201 with no unhandled rejection. The same file's general cases (an async handler that throws, a rejection with no reason, a rejection after the response was sent) fail without the forwarding (3 of 9 tests) and pass with it (9 of 9).
