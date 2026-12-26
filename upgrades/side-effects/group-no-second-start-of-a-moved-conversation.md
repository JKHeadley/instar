- **Harm:** An old note on one computer can still point to a conversation that has moved to another. If the first computer starts it again, two copies of it can answer. On 25 December 2026 the automatic restorer used this path several times. No wrong start was found that day; the missing question was found by reading.
- **Smallest change:** Before a stopped conversation is started again, ask the two existing sources: who owns it now, and is it pinned somewhere. If either clearly names another computer, refuse and name it.
- **Left out on purpose:** The refresh of a running session, the start of new conversations, the moving of conversations and the settings stay as they are. A start that already runs is not called back.

# Side-Effects Review — Group: a stopped conversation is not started again on the wrong computer

**Version / slug:** `group-no-second-start-of-a-moved-conversation`

**Change class:** correction — corrects: observed: on 25 December 2026 the automatic restorer started stopped conversations again through a path that never asks which computer a conversation belongs to. — surface: that path now refuses a conversation that belongs to, or is pinned to, another computer, and says where it is.

## Summary of the change

SessionRefresh gets deadTopicPlacement and calls deadTopicRefusal at the start of respawnDeadBound and again before recordRefresh. A new refusal code topic_elsewhere. server.ts gives it the active owner from the ownership record and hardPinOwner, the reader of a fixed place that another start path already used.

## Composition

The single member is upgrades/side-effects/no-second-start-of-a-moved-conversation.md, with its plain record upgrades/side-effects/no-second-start-of-a-moved-conversation.eli16.md and its release fragment upgrades/next/no-second-start-of-a-moved-conversation.md.

## Decision-point inventory

Between the last question and the start a conversation can still move; the time is short, and the change does not claim to close it.

## 1. Over-block

If the record of the owner is out of date, a start here is refused although the other computer no longer has the conversation. The next message to the conversation goes through the usual way, which has its own rule for an owner that is gone.

## 2. Under-block

If neither source is readable, a second start is as possible as before.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands in the one function that starts a stopped session again, so every caller of it is covered.

## Framework generality

With several computers only one may speak in a conversation. Every way to start one has to ask the same question.

## 4. Signal and authority

A restart of a stopped conversation is now refused when it belongs or is pinned to another computer; nothing else is decided anew. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The restorer sees a refusal and does not start the session. The limit for repeated refreshes is not used up by a refusal.

## 6. External surfaces

The answer of the existing refresh request: a refusal with status 409 and a sentence that names the other computer. No page changes.

## 7. Multi-machine posture

This is about several computers. The owner and the pin are read from what this computer already knows. No question is sent to another computer. On a single computer nothing changes.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Every known way of starting a conversation again now asks where it belongs. Read in the log of 25 December 2026: the restorer used this path, and no start on a wrong computer was found.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The two ways for incoming messages and for the return after a restart asked already. This was the one left.

## Evidence pointers

tests/integration/session-refresh-dead-topic-route.test.ts, tests/unit/spawn-admission-callsite-pins.test.ts. Read in the log of 25 December 2026: the restorer used this path, and no start on a wrong computer was found.

## Seen before

- **Searched:** every way in which a session for a conversation is started, and whether each asks for the owner.
- **Found:** the ways for an incoming message and for the return after a restart ask. The one for a stopped session with an old note did not.
- **Changed:** it asks the same two sources through the same two functions, so the answers cannot drift apart.

## Constitution check

One completed run, 112 standards, 2 possible points, answered here; the code stays.

- **Ownership before an action:** the point is that a start goes on when neither source can be read, or when the owner changes after the last question. The first is on purpose and was so before: a conversation whose place is unknown would otherwise stay silent. The change closes the case in which a source clearly names another computer. The short time after the last question is named as a limit in this record.
- **Least revelation:** the answer names the other computer. The request needs the full key of the agent, and whoever holds it can already read the names of all its computers. A guest cannot make this request.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. The package reader reads it independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The question is asked before the refresh allowance is spent and before a saved conversation can be forgotten, and once more after the waiting step.
2. Only an active owner or an effective pin that names another computer refuses. An error in one source leaves the other in force; two errors refuse nothing.
3. The two existing readers in the server now use the same two functions as the new caller. I compared them with the old lines: same result.
4. The refresh of a running session does not ask, and a test shows it.
5. Limit: a conversation can still move between the last question and the start. The record says so.
