# Restored Codex conversation id side effects

**Change class:** correction — corrects: observed: a Codex conversation restored on a machine with tracked message delivery on refused every message, its own first one included, because its conversation id is recorded only during a first turn that could never start — surface: a restored Codex conversation accepts messages from the start

Tier 1. One runtime file changes: src/core/SessionManager.ts. One test file changes: tests/unit/refused-before-typing-cmt2792.test.ts.

- **Over-block.** None added. The change only lets the existing delivery check find the conversation it needs.
- **Under-block.** The check itself is unchanged: no id, no transcript or no readable size still refuses. An id is recorded only when the transcript is found in the home the session runs under. When it is missing, the session keeps the existing never-started restart. The id is recorded only after the pane reads as ready, so no other message is typed into a pane that is still loading. After a server restart during that wait, the id is not recorded and the never-started restart applies, as before.
- **Layer and authority.** The record is written through setClaudeSessionId, the same path a hook report uses. No new power to act. See docs/signal-vs-authority.md.
- **Interactions.** A resumed session with a recorded id is no longer counted as never started, because its messages can now be delivered. A later hook that reports another id replaces it, as before.
- **External surfaces.** No route or setting changes. The session record of a resumed Codex conversation shows its id from its first message.
- **Multi-machine posture.** Machine-local: the record belongs to the machine that runs the session.
- **Rollback.** Revert the commit. There is no flag, migration or state repair.

## Seen before

- **Searched:** main's source and tests for `codexIncarnationNeverStarted`, `freshPreRolloutBootstrap` and `setClaudeSessionId`.
- **Found:** 2026-12-05, the never-started restart, which restarts a Codex session that never reported an id. A restart of a resumed conversation met the same refusal again.
- **Differs:** this removes the cause for resumed conversations instead of restarting them.
