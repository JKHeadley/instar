- **Harm:** in the 7 days up to 25 December 2026, 54 messages between sessions of one agent were given up after five minutes, because no session held the conversation. Before 20 of them the last session had been closed as idle, before 18 it was gone when the server came up, before 14 the machine itself had started again. The conversation comes back only when a person writes in it, so the message is lost although the agent could have read it at once.
- **Smallest change:** a waiting message calls the start path that late orders already use, once, and the running retry delivers it.
- **Left out on purpose:** the retry and its five minutes, the search for the session, the start path itself, the revival queue, and every message that finds a running session.

# Side-Effects Review — Group: a message starts a conversation that nobody closed on purpose

**Version / slug:** `group-message-starts-closed-conversation`

**Change class:** correction — corrects: observed: 54 messages between sessions of one agent were given up after five minutes within 7 days, because the last session of the conversation had ended and nothing starts it for a message (counted on 25 December 2026) — surface: POST /messages/send and the retry of a message that finds no session

## Summary of the change

MessageRouter calls config.waker.consider() when a same-agent message is holderPending, and noteSent() for each local send. MessageWaker (wakeForMessage.ts) decides synchronously, stores the start before it calls buildTopicStartPath, and returns words for refusalDetail. Tier 2.

## Composition

The single member is upgrades/side-effects/message-starts-closed-conversation.md, with its plain record upgrades/side-effects/message-starts-closed-conversation.eli16.md and its release fragment upgrades/next/message-starts-closed-conversation.md.

## Decision-point inventory

One new decision, whether a message may start a conversation. It is made in code from stored facts, never by a model, and a list names what is allowed. It never holds back a message: without a start everything goes on as before.

## 1. Over-block

A refused or failed start uses up the place of that hour for its conversation and one of the six. That is on purpose: a start that fails again and again must not run in a loop.

## 2. Under-block

A session that ended because its process was closed by hand while the machine had started again earlier in its life counts as lost. A stop given before this version is not in the new file.

## 3. Level-of-abstraction fit

Simplest sound route: the place where the router already knows that nobody holds the conversation, because every way of sending goes through it: the route, another machine, and each pass of the retry.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the start path starts the conversation in the framework it had.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The revival queue goes first: in the first 90 seconds after a server start nothing is started for a message, and a session that is running again ends the question. Late orders use the same start path; it refuses a second start while a session is alive. The stop record of the revival queue is unchanged, because one of its readers treats every known stop as lasting.

## 6. External surfaces

The answer of POST /messages/send can carry one more half sentence in notice. The field report of that route is now stored with the message. Two small files in the state folder: message-wakes.json and operator-stop-times.json. No new route, no setting and no message to a person.

## 7. Multi-machine posture

Only the machine that received the message for one of its own conversations can start it, and the start path asks for the ownership of the conversation first. A conversation held by another machine is not started here. The report mark travels inside the message; an older version ignores it. Each machine keeps its own two files: six starts an hour is the limit of one machine, and the first message of a started session is barred on the machine that sends it.

## 8. Rollback cost

Revert the commit. The two small files stay and are read by nobody.

## Conclusion

The way from the message to the start and back is proven with real parts and a stand-in for the start. The first real start is looked at after the installation: one message, one start, one delivery, nothing shown to the person. Counted on 25 December 2026 from the stored messages and the record of ended sessions of 7 days: 54 messages given up because no session held the conversation. 52 of them had an end reason that would be eligible now. That is a count of end reasons only, not of starts: the old records carry no report mark, and the other limits still apply, above all the three free places. The other 2 ended without a restart of the machine and look like a close on purpose; they stay uncovered. Outside the test runner each of the 28 conditions was taken out once, and each time at least one case failed.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Repeats are bounded: one start per conversation and hour, six in an hour for all, both stored before the start and valid after a restart. At the sixth one line goes to the session of the Chief of Staff, at most once an hour.

## Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts, tests/e2e/relay-holder-retry-lifecycle.test.ts, tests/e2e/messages-reach-renamed-sessions-wiring.test.ts, tests/unit/cos-owner-pause.test.ts. Counted on 25 December 2026 from the stored messages and the record of ended sessions of 7 days: 54 messages given up because no session held the conversation. 52 of them had an end reason that would be eligible now. That is a count of end reasons only, not of starts: the old records carry no report mark, and the other limits still apply, above all the three free places. The other 2 ended without a restart of the machine and look like a close on purpose; they stay uncovered. Outside the test runner each of the 28 conditions was taken out once, and each time at least one case failed.

## Seen before

- **Searched:** the way of a message from the route to the retry, the search for its session, the start path of late orders, the revival queue, the stop record, the record of paused projects, open changes and changes not yet landed in the same files.
- **Found:** a start path that shows nothing to the person exists already and has the checks for a stop, a stand-down, another project and another machine. It is used as it is.
- **Differs:** the revival queue brings back a session that ended in the middle of work. A session that was idle is not its business, and it does not know that a message waits.

## Constitution check

One completed run on this text on 25 December 2026, 112 standards, ten possible points, answered here; the code stays.

- **Judgment Within Floors, once per conversation and six in all within an hour.** Both numbers are part of the order and are chosen small on purpose, because the machine starts sessions here without anybody asking for it. They are no measured best values. Whoever is not started is treated as before this change, and the sender hears which limit it was.
- **Judgment Within Floors, the first 90 seconds.** In that time the revival queue brings sessions back by itself, and two paths that start the same conversation are the harm to avoid. A message is tried again at about 45, 105 and 225 seconds, so it loses no chance by waiting.
- **Judgment Within Floors, three free places.** They are kept for a person who writes and for jobs. A message between sessions is the least urgent of the three.
- **Judgment Within Floors, the first message of a started session.** A started session usually begins by reporting or asking, and that would wake the next one. Only this one message is barred, a second one is not, and a conversation that is awake receives it as always.
- **Verify the State, Not Its Symbol.** Right, and said openly under what this change does not catch: a process closed by hand after an earlier restart of the machine looks like a lost one. A stop through the agent's own ways is stored and holds.
- **A Directive Holds Until Superseded or Done.** A stop given before this version is not in the new file. A stop also ends the session, and an end by a stop is not on the list of ends that are started. What is left is a stop that did not end its session, given before the installation.
- **Always a Multi-Machine Entity.** The machine that carries out a stop stores it, also when the stop was forwarded to it. When a conversation moves later, its session there is newer than the stop, and a stop counts from the start of the last session.
- **Accepted Intake Must Drain.** The five minutes are not changed. Before this change every such message was given up unless a person wrote; now most of the reasons for it are gone. What is given up is still recorded, and the sender is still told.
- **No Unbounded Self-Action.** Nothing here repeats by itself: each start needs a new message, and a refused start uses up its hour. Two sessions cannot wake each other in turn with their first messages.
- **Simplest Robust Route.** Right that a stand-in is no real start, and the record says so. The start path itself is in use for late orders. The first real start is looked at after the installation.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 2128af09, at f6291189 and again at bc00521f.

**Verdict:** PASS on the code, by reading, on 25 December 2026.

1. Only four ends and the proven restart of the machine are allowed, and a fact that cannot be read starts nothing.
2. Every way in which a stop reaches the server goes through the two functions that now also store it. The start path asks the memory and the emergency-stop file once more.
3. A refused start uses up its hour; that is the safe side.
4. On a machine where nearly all session places are taken, nothing is started. Six an hour and the bar for the first message hold for one machine.
5. The reader found a sentence that was wrong after a refused start, and a large record that was read too early. Both were changed.
6. The builder added what happens when a stop cannot be stored. The reader went through the breaks in between: each of them ends in no start.
