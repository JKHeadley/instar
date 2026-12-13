# Five safety checks keep working for a session whose sign-in token is out of date

**What changed.** Each session keeps the token for its agent's own server that it was started with. When that token changes, the server refuses it, and five checks that ask the server (the stand-down guard, the end-of-turn response review, the attribution check, the end-of-turn stop check and the organization policy check) quietly skipped their check for that session. Now each of them reads the current token once from the agent's secret store and asks again. If the server still refuses, the check behaves exactly as before and the agent records one line naming the session and the check.

**Why.** On 9 Dec 2026 one long-running session on the Studio held an out-of-date token; every check above was being skipped for it without any record.

**What stays the same.** A session whose token is current is checked exactly as before, with one request. No check now refuses something it used to let through. The token is never printed or recorded.

## What to Tell Your User

Nothing. This only affects the agent's own long-running sessions.
