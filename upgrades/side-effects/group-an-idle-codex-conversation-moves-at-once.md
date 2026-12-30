- **Harm:** A person can move a conversation to another of their computers. An idle conversation should go at once. With Codex it never did: Codex keeps a small listener running beside itself for the whole session, and the move took that listener for work. So it waited the full thirty seconds, closed the conversation as if it had been interrupted, and told the person that the last answer may be incomplete, although nothing had been running.
- **Smallest change:** one question with one purpose: the move alone asks whether this Codex conversation is really idle, once while it waits and once more right before it closes. No setting, no new stored format, no new message.
- **Left out on purpose:** the limit of thirty seconds, the one notice after a move that did interrupt work, every other place that asks whether a session is busy, moves nobody asked for, and every program other than Codex.

# Side-Effects Review — Group: an idle Codex conversation moves to another computer without waiting half a minute

**Version / slug:** `group-an-idle-codex-conversation-moves-at-once`

**Change class:** correction — corrects: observed: in a trial with two computers every move of an idle Codex conversation waited the full thirty seconds — surface: moving a conversation to another computer

## Summary of the change

SessionManager.ts gets the question whether a Codex conversation is idle for a move, and asks it in the wait and at the close. server.ts passes the purpose from the two places where a move waits.

## Composition

The single member is upgrades/side-effects/an-idle-codex-conversation-moves-at-once.md, with its plain record upgrades/side-effects/an-idle-codex-conversation-moves-at-once.eli16.md and its release fragment upgrades/next/an-idle-codex-conversation-moves-at-once.md.

## Decision-point inventory

Is the session recorded as Codex, is its input field empty with no answer in progress, which programs run under it: facts read from the system. No judgment is made.

## 1. Over-block

A move is given up when a command starts, or a message is just being handed over, between the last look and the close. The person who asked reads that the transfer was aborted and that the topic stays whole on its current machine, and asks again. This is what happens with Claude conversations today.

## 2. Under-block

The listener is recognised by the name and form of its command line, directly under the conversation. If a later Codex renames it, it counts as work again and the move waits its thirty seconds, as before this change.

## 3. Level-of-abstraction fit

Simplest sound route: the question of the move itself. Changing the general question would have changed every reader of it, also those that end sessions.

## Framework generality

Codex only, and only a session that is recorded as Codex. Claude and every other program take the way they took before.

## 4. Signal and authority

No new authority. Who may move a conversation is not touched. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The guard at the close still holds for every other reason, such as a protected session or a message being delivered. A forced close after thirty seconds is not touched. The release this stands on changed other parts of SessionManager.ts; the own lines are the same there.

## 6. External surfaces

No new text. The notice that something may be incomplete no longer appears after a move of an idle Codex conversation.

## 7. Multi-machine posture

The computer that gives the conversation away decides, from its own running programs. Nothing new is sent between computers.

## 8. Rollback cost

Revert the commit. The move waits thirty seconds for Codex again.

## Conclusion

An idle Codex conversation moves at once, a working one is treated as before, and in doubt it counts as working. To be looked at after the installation: an idle Codex conversation moves without the half minute and without the notice, and one with a running command still waits and gives its one notice.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each look ends with its answer. Nothing is stored and nothing runs on.

## Evidence pointers

tests/unit/session-manager-terminate.test.ts. To be looked at after the installation: an idle Codex conversation moves without the half minute and without the notice, and one with a running command still waits and gives its one notice.

## Seen before

- **Searched:** every place that asks whether a session still works, and every step of a move that can hold it up.
- **Found:** two places judge the running programs of the conversation, the wait and the guard at the close. Repairing only the first would have made the close refuse, and the move would have been taken back.
- **Used again:** the existing reading of the Codex screen, which says idle only for an empty input field with no answer in progress, and the existing walk through the running programs.
- **Differs:** a login change already treats this listener as resident. A move has to be sure of an empty input field as well, therefore it asks its own question.
- **Honest limit:** typed text that was not sent, an open choice or a screen that cannot be read still makes the move wait up to thirty seconds, as before.

## Constitution check

One completed run on the record on 29 December 2026 at 18:44 Pacific, 113 standards, 4 possible points, all answered here:

- **A Codex answer without a running program under it (Verify the State, Not Its Symbol):** the move does see it. The reading of the Codex screen calls a conversation idle only when the input field is untouched and no answer is in progress; the working line and waiting messages both count as busy. The draft of the record spoke only of the empty input field and now names both. A screen that cannot be read counts as busy too, and everything is read a second time right before the close.
- **Knowledge about Codex in the session manager (Framework-Agnostic and Framework-Optimizing):** the reading of the Codex screen stands in its own Codex file and is only called here. The one new line about the listener stands in the walk through the running programs, beside the same kind of line for the file watcher of Claude. A general rule for all programs would have changed the answer for moves nobody has a finding about.
- **The limit of thirty seconds (Judgment Within Floors):** it is as old as the move itself and is not changed here. It is the ceiling for a move that a person asked for, so that a request always ends. The change takes needless waits away and makes no wait shorter for a conversation that works: that one still gets the full time and the one notice.
- **The person asks again when something starts in the last moment (No Manual Work):** this is what a move of every other conversation does today. Moving a conversation while something has just begun is no longer what the person saw when they asked, therefore the conversation stays whole and the person reads why. Trying again by itself would be a new behaviour for every program and belongs to a change of its own.

## Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The whole difference was read in its place: the wait of the move, the guard at the close, the last check before the close and the evidence that is kept about a closed session. All of them ask the same question for a Codex move.
2. Only the two callers of a move name the purpose. Every other reader of the general question gets the same answer as before.
3. The listener is left out only when it stands directly under the conversation and its command line has exactly its form. What it started counts as work.
4. An unreadable list of programs, a missing program number and an unreadable input field all count as busy. In doubt nothing is closed early.
5. Known and accepted: a command that starts, or a message that is just being handed over, between the last look and the close gives the move up. The conversation stays whole on its computer, and the person asks again. Claude conversations behave like this today.
6. Known and accepted: unsent text, an open choice or an unreadable screen makes a move wait up to thirty seconds, as before.
7. The change was read on an earlier release first. Its own lines were compared by program on each release since, last on the one it stands on, and are the same.
8. The reader ran no tests. The test runs are listed apart. A trial with two real computers is planned before the change lands.
