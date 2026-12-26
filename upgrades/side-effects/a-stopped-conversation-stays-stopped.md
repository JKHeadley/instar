# A conversation you stopped stays stopped until you write again: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 a session ended by an emergency stop was started again by the server after 23.5 and after 60.9 seconds, in both tries. — surface: the check that starts a conversation again when a message was left unanswered.

Tier 1. Runtime file: src/monitoring/SessionMonitor.ts, src/commands/server.ts. Test file: tests/unit/SessionMonitor.test.ts.

- **Harm removed.** An emergency stop ended a session at once and said so. Then the server started a new session for the same conversation by itself, after 23.5 seconds in one trial and 60.9 seconds in the other. The check that looks every minute for unanswered messages took the stop message for one of them. The new session happened to read the stop and did not go on, but that rested on the model reading well and not on the program.
- **Smallest change.** Before the check does anything for an unanswered message, it asks the saved record of stops. If the conversation, or everything, was stopped at or after that message, it does nothing. It asks once more right before a restart, for a stop that came in the meantime.
- **Left out on purpose.** A conversation that ended without a stop is still brought back, and a new message after the stop starts it as before. The stop itself, its record and its receipt do not change. No setting and no new state.
- **Over-block and under-block.** It holds for this check. Other parts of the server that can start a session are listed separately, and most of them already ask for a stop.
- **Failure.** If the saved list cannot be read, the stops recorded since the server started still count, and the failure is reported. Then a stop from before the last server start could be missed, as today.
- **Does the server wait?** Nobody waits. It is one small file read, and only for a conversation with an unanswered message and no healthy session.
- **Layer and authority.** It lets the check do less: after an operator stop it starts nothing. It gives no part of the program a new power. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer asks its own record of stops, for the conversations it serves itself. Conversations served by another computer are left alone before this question, as before.
- **External surfaces.** Nothing on a page. In a stopped conversation the unwanted new session and the notice that it could not be restored no longer appear.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** every step of the minute check that can start a session, and every place that records a stop.
- **Found:** besides the restart itself, an earlier recovery step in the same check can start a session after a crash or an error loop. The stops in memory are gone after a server restart; the saved ones stay, and the start for a waiting message already reads those.
- **Changed:** the question stands before the first of these steps and reads the saved record.

## Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays, one sentence on the limits is worded more exactly.

- **Structure instead of memory, a stop during a start:** the question is asked immediately before the start, and before every earlier recovery step. What remains are the few seconds in which a new session is already coming up. That window exists for every start of a session, also for one a person asked for, and is not made wider here. The fault that was seen, a start long after the stop, is closed by the program.
- **Several computers:** this check only looks at conversations that have a session on this computer and that no other computer serves. The computer that ended the session is the one that recorded the stop. A conversation that moves is served from its new place by its next message.
- **A message written just before a stop:** a stop means that what was asked before it is not to go on. The message is not lost: it stays in the history, and the next message starts the conversation with it. Taking it up again by itself is exactly the fault this change repairs.

## Framework generality

What the owner stopped is answered by the stop. Only something new from a person starts it again.
