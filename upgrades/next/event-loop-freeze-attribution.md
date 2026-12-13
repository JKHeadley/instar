<!-- bump: patch -->

## What Changed

The server now names what held its main thread. The periodic callbacks registered in `src/commands/server.ts` and `src/server/AgentServer.ts` (127 timer sites) and every HTTP handler are timed with two clock reads each; the event-loop gauge keeps the single longest of them per 5-second window. When a window holds a freeze of 1 second or more, the server logs one line, `[event-loop] freeze <ms> ms; longest span <name> <ms> ms`, and keeps the last 50 such freezes on the authenticated `/health` body as `eventLoop.recentFreezes`. Log lines are capped at 60 an hour, followed by one summary line. Nothing else changes: every callback and handler runs as before.

## What to Tell Your User

When Echo's server pauses for a second or more, it now records which of its own tasks was running, so a slow server can be traced to its cause without attaching any tool to it. Nothing you use behaves differently and you do not need to do anything.
