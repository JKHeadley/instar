# A session stopped by its usage limit goes on when the limit is over: side effects

**Change class:** correction — corrects: observed: a running Antigravity session was stopped by its usage limit in the middle of its work and stood still for hours after the limit was over — surface: work that a usage limit stopped goes on by itself when the limit is over

Tier 1. Runtime files: src/core/SessionManager.ts, src/commands/server.ts, src/providers/adapters/antigravity-cli/observability/sessionId.ts, src/providers/adapters/antigravity-cli/transport/agySessionPlacement.ts. Test file: tests/integration/agy-wall-wakes-stopped-session.test.ts.

- **Harm removed.** A session that hits its usage limit in the middle of its work stops and waits. When the limit is over, nobody tells it. It stands still until somebody writes to it. Seen: one session stood still for hours after its limit had ended.
- **Smallest change.** The server looks once a minute anyway whether a limit is over. It now also looks at the running sessions, and types one line into those that this limit stopped. Whether a session stands still is read from its own log, so no new store and no setting is needed.
- **Left out on purpose.** Only Antigravity sessions that belong to a conversation are reached. A scheduled job has no such log on record and is not reached. Codex does nothing by itself after a limit either; a trial showed that, and it gets its own small change. A person gets no message about it.
- **In both cases.** A session is halfway through a long task when its usage limit is reached. The limit ends in the night. The session gets the line "The usage limit is over, please go on." and goes on. It gets that line once for this limit.
- **Over-block.** A session that is paused by its owner, has an open menu, or has worked since its limit gets nothing. If the pause cannot be read, it gets nothing either, and is looked at again a minute later.
- **Under-block.** If the log of a session cannot be read, it is not woken, and the server log says so. After a restart of the server the length of the pause between two lines is forgotten, so one line can come earlier than planned. A session that had finished its task and met the limit with a last small request gets the line too; that costs one short turn.
- **Layer and authority.** In the place that already acts when a limit is over. It uses the same reading of the limit, the same way to type a line for a session, and the same question whether the owner has paused the conversation. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** After a restart the server reads the whole log again. An old line that says "resets in 44 minutes" used to block the account anew, counted from the restart. The end is now counted from the time in that line, so an old limit no longer comes back.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. A running session and its log live on one computer, and the server of that computer wakes it.
- **External surfaces.** One line typed into a session of our own. It states a fact and asks to go on; it gives no new task and no permission, and the server notes it as its own line and not as the line of a person. Nothing goes to a person or to another agent.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 8 findings. Four made the text more exact, none changed a line of the program.

- Framework-Agnostic, Codex stands still after a limit too: true. The two programs write different logs, so Codex gets its own small change behind this one. The text now says so.
- Verify the State, a finished session can look like a stopped one: true in one rare case. It then gets one line and answers with one short turn. The text now names it.
- Session Input Is a Principal, who speaks in the typed line: the line states a fact and asks to go on. It gives no task and no permission, and the server notes it as its own. The text now says so.
- Judgment Within Floors, where the five hours come from: the reason in the text was wrong, because longer limits exist. Five hours is what the program already assumes when a limit names no end. Corrected.
- Ownership-Gated Side Effects, a conversation that has moved to another computer: only a session that still runs on this computer can get the line. After a move the old one is closed, and until then its tools are refused.
- No Unbounded Loops, no last try: chosen on purpose. After a day of refusals the work still waits. The pause grows to five hours, and a session that is ended or paused gets nothing.
- Simplest Robust Route, not yet seen live: the limits say exactly what was seen and what was not.
- No Deferrals, the look at the first real case: it is recorded as an open promise with an owner, and it is no missing part of the change.

## Seen before

- **Searched:** what happens today when a limit is over, and earlier changes to usage limits of Claude, Codex and Antigravity.
- **Found:** a message that was held back during a limit is delivered afterwards already. A session that was running when the limit came was left out.
- **Reused:** the same look once a minute and the same reading of the limit. New is only the question whether a running session stands still.
