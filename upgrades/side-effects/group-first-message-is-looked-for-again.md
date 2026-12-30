- **Harm:** one look decided. An empty, unreadable or half drawn screen counted as an open menu, so Enter was not pressed, the message was marked as never to be sent again, and the report named a menu nobody had seen. Seen twice on 27 December 2026; both messages arrived some seconds later, by another way. A trial on 28 December showed a second fault: two messages met while an old session took its first one after a restart of the server. The session was replaced in the middle, and the late look then marked the message of its successor, because it went by the name only.
- **Smallest change:** one method split into a look and a decision, a short row of looks, the exact session handed to the look, and one small list in memory of the first messages that are on their way. No new setting, file, timer or program.
- **Left out on purpose:** how the text is pasted, the waiting time before the Enter, and the rules for what counts as a menu are not touched. The files of the delivery record are not touched.

# Side-Effects Review — Group: the first message of a new session is looked for again before it counts as unsent

**Version / slug:** `group-first-message-is-looked-for-again`

**Change class:** correction — corrects: observed: a first message was left in the input box and reported as an open menu although no menu was seen — surface: the start of a session

## Summary of the change

lookForFirstMessage answers message, dialog, empty, unreadable or other from one capture. firstMessageDelayedEnterCheck decides on the first look, or repeats it every 500 ms for at most 10 s; it compares the session record and the tmux id with those of the paste. A small map holds until when a first message is on its way; requiresCodexGenerationRespawn and noteCodexNeverStarted do not replace or restart that session meanwhile.

## Composition

The single member is upgrades/side-effects/first-message-is-looked-for-again.md, with its plain record upgrades/side-effects/first-message-is-looked-for-again.eli16.md and its release fragment upgrades/next/first-message-is-looked-for-again.md.

## Decision-point inventory

Whether Enter is pressed: only when the message is seen. Whether an old session without a conversation is replaced: not while its first message is waiting for the recovery, being typed, or submitted less than two minutes ago; at once again when that message was refused, unless another message waits for an open menu there.

## 1. Over-block

A screen that shows nothing certain for ten seconds still gets no Enter, and the message may stay unsent there. This includes a first message of fewer than eight characters on a screen without a status line. That is said in the report with its true reason.

## 2. Under-block

Enter is still pressed only when the message is seen in the input box. More looks give a dialog more chances to be seen, and none to be answered.

## 3. Level-of-abstraction fit

Simplest sound route: the look is repeated where the key is pressed, and the replacement is held in the one function that decides it, so every way a message comes in is covered.

## Framework generality

When a session starts, the server pastes the first message into its input box and presses Enter a moment later. Before the Enter it takes one look at the screen, so that it never answers a menu by mistake.

## 4. Signal and authority

It gives no new authority. No key is pressed that was not pressed before for the same evidence. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The lease of a recorded delivery is checked before the looks and once more after them. Later writes to the same session wait in its line, as before. Since version 1.3.2952 a message waits while a menu is open. The proof comes first and the look for a menu last, right before the key, so a menu that opens during the looks gets no Enter. A session for which a message waits at an open menu is not restarted, because the restart would lose that message. A second message to an old session becomes a waiting row, as it does for a young session today. Since version 1.3.2967 a short message to Codex is pasted as well and no longer typed. So the first Enter of a short first message is now decided by this look too. The status line under the input box counts as proof there, whatever the length of the message.

## 6. External surfaces

The start of a session, and one line in the log of the server when no Enter was pressed.

## 7. Multi-machine posture

Each machine types only into its own sessions. Nothing goes to another machine and nothing new is stored, so the order of the updates does not matter.

## 8. Rollback cost

Reverting the commit brings back the single look. Nothing is stored, so nothing is left over.

## Conclusion

A first message is sent when it is seen, a menu is never answered, and an uncertain outcome is named by what was really there. To be looked at after the installation: how many starts report an uncertain first message, and which of the four words the report names. The trial with two messages that meet after a restart is run on this version before it is installed, on 30 December 2026, in a home made for trials.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The list of first messages is in memory only, one entry per session, and old entries go when a new one is written.

## Evidence pointers

tests/unit/inject-refuses-menu-pane.test.ts, tests/unit/session-manager-pending-inject-wiring.test.ts. To be looked at after the installation: how many starts report an uncertain first message, and which of the four words the report names. The trial with two messages that meet after a restart is run on this version before it is installed, on 30 December 2026, in a home made for trials.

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

## Second-pass review

**Reviewer:** echo-claude-builder-two, not the author
**Verdict:** CODE PASS on 28 December 2026, read on f2ef45d0e01a51cf6e77ab0bceffd42e83c3055a

- Read the whole difference, the source file and both changed test files; no test was run by the reader.
- Read together with the change that lets a message wait while a menu is open: the proof comes first, then the look for a menu, then the key, with no wait between the last two.
- Looked for another way to a restart that loses a waiting message and found none besides the known one: when a person writes to a session that never began a conversation, it is replaced as before.
- Noted without asking for a change: after a restart of the server a refused first message holds back the one behind it again, as before.
- On 28 December 2026 main had changed the same three lines (a short message to Codex is pasted). The reviewer read the three joined places on ee4d9d61e426b8396a6b5a59a185f6b177e18428 and carried the pass to it. Known limit: a first message under eight characters, on a screen without a status line, proves nothing; it gets no Enter, one report, and is not typed twice.

Laid on a newer release as 756368c6e5312073bca51b83a1979503b122e90f: its 443 added and removed lines equal those that were read, compared by program.
