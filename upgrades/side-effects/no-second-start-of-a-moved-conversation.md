# A stopped conversation is not started again on the wrong computer: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the automatic restorer started stopped conversations again through a path that never asks which computer a conversation belongs to. — surface: that path now refuses a conversation that belongs to, or is pinned to, another computer, and says where it is.

Tier 1. Runtime file: src/core/SessionRefresh.ts, src/commands/server.ts. Test file: tests/integration/session-refresh-dead-topic-route.test.ts, tests/unit/spawn-admission-callsite-pins.test.ts.

- **Harm removed.** An old note on one computer can still point to a conversation that has moved to another. If the first computer starts it again, two copies of it can answer. On 25 December 2026 the automatic restorer used this path several times. No wrong start was found that day; the missing question was found by reading.
- **Smallest change.** Before a stopped conversation is started again, ask the two existing sources: who owns it now, and is it pinned somewhere. If either clearly names another computer, refuse and name it.
- **Left out on purpose.** The refresh of a running session, the start of new conversations, the moving of conversations and the settings stay as they are. A start that already runs is not called back.
- **Over-block and under-block.** A stopped conversation that clearly belongs elsewhere is refused. An unreadable answer refuses nothing.
- **Failure.** If one source cannot be read, the other still counts. If both cannot be read, everything goes on as before the change.
- **Does the server wait?** No. Both answers are already in memory.
- **Layer and authority.** A restart of a stopped conversation is now refused when it belongs or is pinned to another computer; nothing else is decided anew. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several computers. The owner and the pin are read from what this computer already knows. No question is sent to another computer. On a single computer nothing changes.
- **External surfaces.** The answer of the existing refresh request: a refusal with status 409 and a sentence that names the other computer. No page changes.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** every way in which a session for a conversation is started, and whether each asks for the owner.
- **Found:** the ways for an incoming message and for the return after a restart ask. The one for a stopped session with an old note did not.
- **Changed:** it asks the same two sources through the same two functions, so the answers cannot drift apart.

## Constitution check

One completed run, 112 standards, 2 possible points, answered here; the code stays.

- **Ownership before an action:** the point is that a start goes on when neither source can be read, or when the owner changes after the last question. The first is on purpose and was so before: a conversation whose place is unknown would otherwise stay silent. The change closes the case in which a source clearly names another computer. The short time after the last question is named as a limit in this record.
- **Least revelation:** the answer names the other computer. The request needs the full key of the agent, and whoever holds it can already read the names of all its computers. A guest cannot make this request.

## Framework generality

With several computers only one may speak in a conversation. Every way to start one has to ask the same question.
