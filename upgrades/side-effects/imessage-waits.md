# An iMessage written while the session is starting is answered too: side effects

**Change class:** correction — corrects: observed: in a test with the real message reader the second of two iMessages, written while the session for the first one was starting, was skipped and never came again — surface: a person who writes two iMessages one after the other gets an answer to both

Tier 1. Runtime files: src/commands/server.ts. Test file: tests/unit/imessage-second-message-during-start.test.ts.

- **Harm removed.** The first iMessage of a person starts a session, and that takes a while. What the same person wrote in that time was skipped with one line in the log and never came again. The person saw both messages as sent and got an answer to the first only. No real case is known; the test shows it every time.
- **Smallest change.** What comes while the session is starting is kept in order and handed over right after the start. It waits until the first message of the session is in, the way letters between sessions already do. No setting, no store, no timer that repeats.
- **Left out on purpose.** If the start fails and nothing was written since, it stays as before: one line in the log and nothing for the person. If the server itself ends during the start, what waited is gone, as before. The start text, the permission to write and the sending of answers are not touched.
- **In both cases.** A person asks to have the ferns watered. The session starts. Ten seconds later they write that the lemon tree needs water too. The session starts with the first message and then reads the second one.
- **Over-block.** None. Nothing that arrived before is held back now, except during a start, and then for at most 30 seconds after the session is there.
- **Under-block.** A message written in the very moment in which the start reads the recent conversation can stand in the start text and be typed once more. The other way round it would be lost.
- **Layer and authority.** In the one function that decides whether an iMessage is typed into a session or starts one. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The start reads the last 30 messages of the conversation. What stands in them is taken out of the waiting ones, so it is not typed a second time. The mark that a first message is still on its way exists already and is only asked.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. iMessages are read from the Messages program of one Mac, and what waits there belongs to a session that is starting on the same Mac.
- **External surfaces.** iMessage only. The log no longer holds the first 80 characters of a message that is typed into a session.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-30, on the whole text without the numbers of the test runs: 6 findings. One changed the text, none changed a line of the program.

- Verify the State, Not Its Symbol, the text promised that each message comes once: right. The text now says that in one rare moment a message can be read twice, and why.
- Nothing that mattered is silently lost, what waits is gone if the server itself ends during the start: this is so today and stays so. The change makes the loss rarer, because the message is now handed over in every other case. A store for it would be a second mechanism, and no such loss is known.
- Accepted Intake Must Drain, a failed start with nothing written after it stays without an answer: this is so today too. The change does not touch how a failed start is reported.
- Judgment Within Floors, the limit of 30 seconds: letters between sessions wait for the same mark with the same limit. It counts only after the session is there. It is there so that a mark that never clears cannot hold a message back for ever.
- A Session Grounds in Its Full History, the last 30 messages: the start reads them today, and this change does not alter it. It only looks there for what the session has already been given.
- Simplest Robust Route: one short list in the function that decides already, and a mark that exists already. No setting, no store and no second timer were added.

## Seen before

- **Searched:** the ways of the other channels into a starting session, and earlier changes to iMessage and to the first message of a session.
- **Found:** letters between sessions already wait until the first message of a starting session is in.
- **Reused:** the same question is asked here. New is only the short list of what waits, for each person whose session is starting.
