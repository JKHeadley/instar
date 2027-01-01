# You are told when an answer waits on a machine that does not respond: side effects

**Change class:** correction — corrects: observed: an answer written on a machine that stopped responding waited there and nobody was told; only a machine without a bot token told the others that it held one, and what it told was shown in no message. — surface: what the leading machine says when answers wait on a machine it cannot reach.

Tier 1. Runtime file: src/commands/server.ts, src/messaging/telegram-origin/TokenlessHeldDebt.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts, src/testing/selfActionRegistry.ts. Test file: tests/unit/telegram-origin/tokenless-held-debt.test.ts, tests/integration/telegram-origin-held-replies.test.ts, tests/integration/fixed-health-alert-route.test.ts.

- **Harm removed.** An agent can run on several machines, and one of them leads and sends. An answer written on another machine waits there until the leading one takes it. When that other machine stops responding, the answer stays on it. The person who asked saw nothing and could not know that an answer existed. The machines already had a note for this, but only a machine without a bot token wrote it, and nothing ever spoke about it.
- **Smallest change.** Every machine that holds an answer because it does not lead now tells the others that one waits: its number, its conversation and its time, never its text. When that machine has been silent for 15 minutes, the leading machine writes one line in the message hub. The line closes by itself when the machine is back or nothing waits there any more.
- **Left out on purpose.** A machine that is already cut off when the answer is written has told nobody, so nothing can be said about that answer. Notices of the server and messages of scheduled jobs are not counted, because nobody waits for them. The six hours an answer may wait stay as they are.
- **Over-block and under-block.** Nothing new is blocked.
- **Failure.** If a machine cannot be told, it is told at the next look, 30 seconds later. If the line cannot be written, it is tried again a minute later. A failure never touches the answer itself.
- **Does the server wait?** No. The report runs beside the sending of messages and not before it.
- **Layer and authority.** No authority changes. The line informs and decides nothing. Only the machine that holds an answer can close its own note, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the answer tells the others on the same signed way as before. The leading machine speaks. Which lines went out is kept on each machine by itself: when another machine takes the lead during the same outage, it can write the line once more, and the row on the old one closes later by itself. The form of the note is unchanged, so an older version on the other side understands it.
- **External surfaces.** None is changed. The message hub gets one new kind of line.
- **Rollback.** Reverting brings the silence back. The note file stays readable for the old version. The small file with the lines that went out is then not read any more.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that holds an answer because the machine does not lead, every reader and writer of the existing note, the hub line and how it closes, and the tests of all of these.
- **Found:** the note, its signed way between the machines and its closing exist. Two things were missing: a machine with a bot token did not write it, and the only reader was a status page.
- **One way instead of two:** the report at the moment of holding is removed. The regular look at the held answers, every 30 seconds and right after a hold, now makes it for every kind of held answer, and tells a machine later that could not be reached at first.
- **Unknown is not gone:** a machine that the pool does not list is never named.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named seven points; each is answered here.

- **Fifteen minutes for every answer.** A machine that restarts or changes its network is back within minutes, and its answer then arrives by itself. A line before that would mostly name machines that are not gone. The limit is a plain rule on purpose: the note between the machines carries no text, so nothing there could judge how urgent an answer is.
- **Messages of scheduled jobs.** Right that somebody may wait for a report. The line says "answers for you wait there", and that is true only for what a session wrote to a person. A job that must report is followed where its runs are recorded. This change does not alter that.
- **The six hours.** They were there before and are not touched. After them an old answer is not sent, because it may no longer fit the conversation. The line asks the person to ask again if they need the answer now.
- **Kept on each machine by itself.** Only the leading machine says a line, so a second one can come only when the lead changes during the same outage. One repeated line does less harm than a line that is missing because the shared record could not be reached, and machines that cannot be reached are the case this is made for.
- **One line for each machine.** An agent runs on a few machines, and each line names another one and the conversations that wait there. A machine gets one line in an outage, however many answers wait. All lines pass the existing limit on notices, and a line that was held back goes out later.
- **The file of the lines that went out.** If it is lost, a line can be said once more. Nothing that matters is lost with it: the answers and the notes about them are kept elsewhere.
- **Who may see it.** The line goes to the message hub of the owner and nowhere else. It names conversations and never says what the answer is. The status page keeps the readers it had.

## Framework generality

Works the same for every agent framework. The held answers are read from the message store and not from a session.
