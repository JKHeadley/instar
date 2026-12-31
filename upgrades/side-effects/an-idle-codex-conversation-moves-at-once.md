# An idle Codex conversation moves to another computer without waiting half a minute: side effects

**Change class:** correction — corrects: observed: in a trial with two computers every move of an idle Codex conversation waited the full thirty seconds — surface: moving a conversation to another computer

Tier 1. Runtime file: src/core/SessionManager.ts, src/commands/server.ts. Test file: tests/unit/session-manager-terminate.test.ts.

- **Harm removed.** A person can move a conversation to another of their computers. An idle conversation should go at once. With Codex it never did: Codex keeps a small listener running beside itself for the whole session, and the move took that listener for work. So it waited the full thirty seconds, closed the conversation as if it had been interrupted, and told the person that the last answer may be incomplete, although nothing had been running.
- **Smallest change.** One question with one purpose: the move alone asks whether this Codex conversation is really idle, once while it waits and once more right before it closes. No setting, no new stored format, no new message.
- **Left out on purpose.** The limit of thirty seconds, the one notice after a move that did interrupt work, every other place that asks whether a session is busy, moves nobody asked for, and every program other than Codex.
- **Over-block and under-block.** A move is given up when a command starts, or a message is just being handed over, between the last look and the close. The conversation stays whole on its computer and can be moved again.
- **Failure.** If the programs or the input field cannot be read, the conversation counts as busy. The move then waits up to thirty seconds and goes through with its one notice, as before.
- **Does the server wait?** The wait of an idle Codex conversation is gone. No other wait changes; the limit of thirty seconds stays.
- **Layer and authority.** No new authority. Who may move a conversation is not touched. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that gives the conversation away decides, from its own running programs. Nothing new is sent between computers.
- **External surfaces.** No new text. The notice that something may be incomplete no longer appears after a move of an idle Codex conversation.
- **Rollback.** Revert the commit. The move waits thirty seconds for Codex again.
- LIVE: on with the installation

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

## Framework generality

Codex only, and only a session that is recorded as Codex. Claude and every other program take the way they took before.
