# The first message of a new session is looked for again before it counts as unsent: side effects

**Change class:** correction — corrects: observed: a first message was left in the input box and reported as an open menu although no menu was seen — surface: the start of a session

Tier 1. Runtime file: src/core/SessionManager.ts. Test file: tests/unit/inject-refuses-menu-pane.test.ts, tests/unit/session-manager-pending-inject-wiring.test.ts.

- **Harm removed.** One look decided. An empty, unreadable or half drawn screen counted as an open menu, so Enter was not pressed, the message was marked as never to be sent again, and the report named a menu nobody had seen. Seen twice on 27 December 2026; both messages arrived some seconds later, by another way. A trial on 28 December showed a second fault: two messages met while an old session took its first one after a restart of the server. The session was replaced in the middle, and the late look then marked the message of its successor, because it went by the name only.
- **Smallest change.** One method split into a look and a decision, a short row of looks, the exact session handed to the look, and one small list in memory of the first messages that are on their way. No new setting, file, timer or program.
- **Left out on purpose.** How the text is pasted, the waiting time before the Enter, and the rules for what counts as a menu are not touched. The files of the delivery record are not touched.
- **Over-block and under-block.** Over-block and under-block: when Enter is pressed for a first message.
- **Failure.** If the screen cannot be read, no key is pressed. If the session is gone, nothing is changed for its successor. While the server stops, the first uncertain look is the last one.
- **Does the server wait?** The ordinary start presses Enter at the same time as before. Only a screen that shows nothing certain is looked at for up to ten seconds more, without holding up the server. No model is asked.
- **Layer and authority.** It gives no new authority. No key is pressed that was not pressed before for the same evidence. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine types only into its own sessions. Nothing goes to another machine and nothing new is stored, so the order of the updates does not matter.
- **External surfaces.** The start of a session, and one line in the log of the server when no Enter was pressed.
- **Rollback.** Reverting the commit brings back the single look. Nothing is stored, so nothing is left over.
- LIVE: on with the installation

## Seen before

- **The message is seen in the input box:** Enter, at the same time as before.
- **A menu or dialog is seen:** no key, at once, as before.
- **Nothing certain is seen:** the screen is looked at again every half second, for ten seconds at most. Only then does the outcome count as uncertain, and the report names what was there: an empty screen, a screen that could not be read, or another text.
- **The look belongs to one session.** If that session has ended, or another one has its name now, no key is pressed and the message of the other one keeps its place.
- **A second message waits its turn** while the first one of an old session is still being typed. The session is no longer replaced in the middle.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Why this many seconds.** When the check ran, the limit was three seconds, taken from the wait before the paste. The point was right: the two messages that were held after one look were submitted 3 seconds and more than 10 seconds later by another way. The limit is ten seconds now. A longer one would keep later writes to the same session waiting, and the regular check for a text left in the input box looks after what remains.
- **Why two minutes before a replacement.** It is the time the server already gives a session of this kind to begin its conversation, counted from its start. Now it is counted from its first message as well, because after a restart of the server that message can come long after the start. The proof of progress ends it at once: a session that has a conversation is never replaced this way. A refused message ends it at once too.
- **A fixed pause between the looks.** There are at most 21 looks, half a second apart, for one start, and then it ends for good. A growing pause would only find a message later that is already there. Nothing is started again after the last look.
- **The list in memory is lost with a restart.** What it protects is stored: the waiting first message has its own file. Until the server has gone through these files after its start, every session with such a file counts as one whose first message is on its way. A case covers this.
- **What is looked at after the installation.** The trial with two messages that meet is no longer left for later: it runs on this version before the installation, with a fixed day. The count of uncertain starts has a dated line on the list of looks its builder keeps.

## Framework generality

When a session starts, the server pastes the first message into its input box and presses Enter a moment later. Before the Enter it takes one look at the screen, so that it never answers a menu by mistake.
