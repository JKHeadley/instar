# Codex account move keeps the thread side effects

**Change class:** correction — corrects: observed: a Codex session moved to another subscription account came back with a new thread, while the log said its conversation was preserved — surface: a hand-started or proactive account move of a Codex topic session carries the thread along or is refused before the stop, and the result says resumed only when the new session reports the same thread

Tier 1. Nine runtime files change: src/core/SessionRefresh.ts, src/core/codexResumeRollout.ts, src/core/CodexResumeMap.ts, src/core/SessionManager.ts, src/core/QuotaAwareScheduler.ts, src/core/TopicResumeMap.ts, src/core/ProactiveSwapMonitor.ts, src/core/DeviceLimitSessionMover.ts and src/commands/server.ts.

- **Over-block.** A hand-started or proactive move of a Codex topic session is refused when no thread id is recorded, when two running sessions name the same thread or topic, or when the target login holds a different version of the thread. The automatic rescue still moves the session. After a stop in the middle of a line, a later move back to the old account is refused, because that file ends in a broken line.
- **Under-block.** If the last lines never settle within about three seconds, they are missing in the new account; the log says so and the result stays unverified. File changes are watched across reads and copies, without a lock on the Codex writer. Not every line of the file is parsed.
- **Layer and authority.** The check sits in SessionRefresh, beside the same check for Claude sessions. It adds a refusal and no new power to act. See docs/signal-vs-authority.md.
- **Interactions.** The thread id comes only from the session's own hook report; a file chosen by folder and time never qualifies. The pending move is stored in the existing Codex resume file with the id of the stopped session, so a restart between stop and start continues it and another session cannot take it. The Claude resume map no longer stores Codex ids. A profile switch keeps its own entries. An older version that reads an entry written by this one treats it as an ordinary entry.
- **External surfaces.** The swap result can return `swapped-resume-unverified` for a Codex session. The logs of the device limit and proactive paths no longer claim that a Codex conversation was preserved. No route or setting changes.
- **Multi-machine posture.** Machine-local: conversation files, logins and processes belong to the machine that runs the session.
- **Rollback.** Revert the commit. There is no flag, migration or state repair. No conversation file is ever deleted; a replaced copy is set aside under another name.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `placeCodexResumeRollout`, `CodexResumeMap`, `swapped-and-resumed` and `conversation preserved`.
- **Found:** 2026-12-07, the open pull request #4394, which covers Codex moves in a wider change and conflicts with main, and 2026-12-20, the account move change for Claude sessions, which this one builds on.
- **Differs:** this takes only the Codex move from #4394, uses the copy step main already has, and adds the wait after the stop.
