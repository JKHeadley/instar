<!-- bump: patch -->
## What Changed
Each agent server now keeps an hourly record of requests that present the agent token: the outcome (accepted, wrong token, or agent mismatch), the kind of route, the address the request came from, any forwarded address as an unverified claim, and a count. It is a size-limited file readable only by the agent's own account.

## Why
When a token may have been exposed, there was no way to tell whether it was used, or from where. The server recorded nothing about the caller of an authenticated request.

## What Stays the Same
No request is refused, delayed or answered differently. The token, any part of it, query strings, request contents and other headers are never written. An unknown path is recorded only as "other". Signed machine-to-machine requests are unchanged.

## What to Tell Your User
If a password your agent uses ever leaks, your agent can now check which addresses used it and when, instead of guessing.

## Summary of New Capabilities
A bounded hourly record of agent-token use per machine, at .instar/logs/auth-callers.jsonl.

## Evidence
Unit test tests/unit/authCallerRecord.test.ts: route classes come only from registered literal route heads, so ids, word-only identifiers and unknown paths are never copied; forwarding headers are unverified claims, and ambiguous or malformed values carry no address; the token, cookies and agent id never appear in a row; the hourly key cap holds across flushes with room kept for accepted traffic under a flood of refusals; rotation keeps two files, all at 0600; a write failure drops that flush, reports once an hour and never throws; a link at the log path or a rotated path is refused and its target is left unchanged; a short write is completed, and a stalled one is reported as a failure, never as written; the middleware notes accepted, wrong-token and agent-id-mismatch, and a throwing recorder leaves 200 and 403 unchanged. Integration test tests/integration/auth-caller-record-wiring.test.ts: a real AgentServer writes the rows on stop.
