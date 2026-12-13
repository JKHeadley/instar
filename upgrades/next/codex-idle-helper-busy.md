<!-- bump: patch -->
## What Changed

A Codex session keeps a resident helper process (codex-code-mode-host) beside Codex for its whole life. The process probe the account-swap gate uses did not know that helper, so it counted it as work and every Codex session read as busy, even sitting at an empty prompt. The swap route then answered session-busy, and a Codex session could never be moved off an account that had hit its usage wall. The swap gate now treats that helper as idle, the same way it treats MCP servers. A tool command Codex is running, and anything the helper starts, still counts as work. Only the swap gate changes: the reaper, the idle and age kills, the job wake reaper, the update gate, recovery, the stand-down drain, the rebalance and every other reader of the probe give the same answer as before.

## What to Tell Your User

When one of my Codex conversations is sitting idle and its account runs out of usage, I can now move it to another account. Before this, it always looked busy and stayed stuck on the account that had run out.

## Summary of New Capabilities

None. The existing account swap now works for idle Codex sessions.

## Evidence

Observed on 11 Dec 2026: the swap route answered session-busy for an idle Codex session; the swap-ledger record showed the in-flight turn leg true with zero subagents, and the session's process tree held only its MCP server and codex-code-mode-host. Unit tests in mcp-children-are-baseline.test.ts cover the idle Codex tree reading idle for the swap gate, a tool shell and a child of the helper still reading working, the kill-side readers and the stand-down drain unchanged, checkSessionWorkState reading idle only with the swap option, and the server wiring passing that option only at the swap gate.
