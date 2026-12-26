# A message starts a conversation that nobody closed on purpose: side effects

**Change class:** correction — corrects: observed: 54 messages between sessions of one agent were given up after five minutes within 7 days, because the last session of the conversation had ended and nothing starts it for a message (counted on 25 December 2026) — surface: POST /messages/send and the retry of a message that finds no session

Tier 1. Runtime file: src/messaging/wakeForMessage.ts (new), src/messaging/MessageRouter.ts, src/messaging/sessionAddressResolver.ts, src/messaging/types.ts, src/server/routes.ts, src/commands/server.ts, src/core/ChiefOfStaffLoop.ts, src/data/awareness/messages-reach-renamed-sessions.md. Test file: tests/integration/message-starts-closed-conversation.test.ts, tests/e2e/relay-holder-retry-lifecycle.test.ts, tests/e2e/messages-reach-renamed-sessions-wiring.test.ts, tests/unit/cos-owner-pause.test.ts.

- **Harm removed.** In the 7 days up to 25 December 2026, 54 messages between sessions of one agent were given up after five minutes, because no session held the conversation. Before 20 of them the last session had been closed as idle, before 18 it was gone when the server came up, before 14 the machine itself had started again. The conversation comes back only when a person writes in it, so the message is lost although the agent could have read it at once.
- **Smallest change.** A waiting message calls the start path that late orders already use, once, and the running retry delivers it.
- **Left out on purpose.** The retry and its five minutes, the search for the session, the start path itself, the revival queue, and every message that finds a running session.
- **Over-block and under-block.** A message can stay undelivered although nothing speaks against it: the limits of an hour are used up, or too few places are free. Then it is as it was before, and the sender hears the reason.
- **Failure.** Every fact that cannot be read ends in no start, and the message waits and is given up as before. If a stop cannot be stored, the record is set aside by renaming it, which needs no room on the disk; from then on everything counts as stopped until the operator writes again or a new session has begun. That is wide on purpose: after one missed stop it holds for every closed conversation. If the file itself is damaged, nothing is started until somebody mends it, and the only sign is a line in the log of the server; the file is written in one move, and this has never been seen.
- **Does the server wait?** None for the sender: the start is not waited for. The message arrives with a later pass of the retry, usually within one or two minutes.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that received the message for one of its own conversations can start it, and the start path asks for the ownership of the conversation first. A conversation held by another machine is not started here. The report mark travels inside the message; an older version ignores it. Each machine keeps its own two files: six starts an hour is the limit of one machine, and the first message of a started session is barred on the machine that sends it.
- **External surfaces.** The answer of POST /messages/send can carry one more half sentence in notice. The field report of that route is now stored with the message. Two small files in the state folder: message-wakes.json and operator-stop-times.json. No new route, no setting and no message to a person.
- **Rollback.** Revert the commit. The two small files stay and are read by nobody.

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

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the start path starts the conversation in the framework it had.
