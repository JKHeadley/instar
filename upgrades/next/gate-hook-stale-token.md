# A session with an out-of-date sign-in token can use guarded tools again

**What changed.** Each session keeps the token for its agent's own server that it was started with. When that token changes, the server refuses it. The safety check that runs before guarded tools (for example sending a message to another agent) then said only "returned an unknown action" and refused, so a long-running session could not send through that tool at all. Now the check reads the current token once from the agent's secret store and asks again. If the server still refuses, the message says plainly that the session's credentials were refused.

**Why.** On 9 Dec 2026 a long-running Codex session could not send its finished report, because every guarded send since 8 Dec was refused this way, and the refusal named no cause.

**What stays the same.** A session whose token is current is checked exactly as before, with one request. Every allow, block and approval answer from the server is handled as before. The token is never printed.

## What to Tell Your User

Nothing. This only affects the agent's own long-running sessions.
