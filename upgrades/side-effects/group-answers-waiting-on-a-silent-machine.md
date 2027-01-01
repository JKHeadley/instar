- **Harm:** An agent can run on several machines, and one of them leads and sends. An answer written on another machine waits there until the leading one takes it. When that other machine stops responding, the answer stays on it. The person who asked saw nothing and could not know that an answer existed. The machines already had a note for this, but only a machine without a bot token wrote it, and nothing ever spoke about it.
- **Smallest change:** Every machine that holds an answer because it does not lead now tells the others that one waits: its number, its conversation and its time, never its text. When that machine has been silent for 15 minutes, the leading machine writes one line in the message hub. The line closes by itself when the machine is back or nothing waits there any more.
- **Left out on purpose:** A machine that is already cut off when the answer is written has told nobody, so nothing can be said about that answer. Notices of the server and messages of scheduled jobs are not counted, because nobody waits for them. The six hours an answer may wait stay as they are.

# Side-Effects Review — Group: you are told when an answer waits on a machine that does not respond

**Version / slug:** `group-answers-waiting-on-a-silent-machine`

**Change class:** correction — corrects: observed: an answer written on a machine that stopped responding waited there and nobody was told; only a machine without a bot token told the others that it held one, and what it told was shown in no message. — surface: what the leading machine says when answers wait on a machine it cannot reach.

## Summary of the change

Every machine that does not lead reports the answers it holds. The leading machine writes one line when such a machine is silent for 15 minutes.

## Composition

The single member is upgrades/side-effects/answers-waiting-on-a-silent-machine.md, with its plain record upgrades/side-effects/answers-waiting-on-a-silent-machine.eli16.md and its release fragment upgrades/next/answers-waiting-on-a-silent-machine.md.

## Decision-point inventory

When may the line appear? Only when the pool lists the machine as offline, nothing was heard from it for 15 minutes, and an answer of a session waits there.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

An answer written after the machine was cut off is not known to anybody else, so no line appears for it.

## 3. Level-of-abstraction fit

Simplest sound route: The report is made where the held answers are already read, and the decision stands beside the note it reads. No new message between the machines is added. One small file keeps which lines went out.

## Framework generality

Works the same for every agent framework. The held answers are read from the message store and not from a session.

## 4. Signal and authority

No authority changes. The line informs and decides nothing. Only the machine that holds an answer can close its own note, as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The older report at the moment of holding is removed, so nothing is told twice. The status page that shows the note keeps working and now also shows machines with a bot token. A restart does not write a line again, and a machine that was not heard from since the start is named 15 minutes after the start at the earliest.

## 6. External surfaces

None is changed. The message hub gets one new kind of line.

## 7. Multi-machine posture

The machine that holds the answer tells the others on the same signed way as before. The leading machine speaks. Which lines went out is kept on each machine by itself: when another machine takes the lead during the same outage, it can write the line once more, and the row on the old one closes later by itself. The form of the note is unchanged, so an older version on the other side understands it.

## 8. Rollback cost

Reverting brings the silence back. The note file stays readable for the old version. The small file with the lines that went out is then not read any more.

## Conclusion

A waiting answer on a silent machine is no longer a secret. To be looked at after the installation, in an exercise: one machine is cut off while an answer waits on it: one line must appear, and after its return the answer must arrive once and the line must close. To be looked at after the installation as well: what the line would say in the first 15 minutes.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One line per machine and outage. The check runs once a minute and remembers whom it has named, also across a restart, until that line closes; the rule is registered and tested over three days of silence.

## Evidence pointers

tests/unit/telegram-origin/tokenless-held-debt.test.ts, tests/integration/telegram-origin-held-replies.test.ts, tests/integration/fixed-health-alert-route.test.ts. To be looked at after the installation, in an exercise: one machine is cut off while an answer waits on it: one line must appear, and after its return the answer must arrive once and the line must close. To be looked at after the installation as well: what the line would say in the first 15 minutes.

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

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference with the receiver of the note, the regular look at held answers and the closing of hub lines around it on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 7d8a1004053e677e2c23ca72a7b64880774992b8, carried on 30 December 2026 to head f3f99751cd2f66df96b157d94a7e3d797091451b

1. The list of held answers counts as complete only when it was read to its end. An answer called ended by mistake is told again.
2. When the lead moves, the old leading machine closes its row later by itself, and the new one can write the line once more in the same outage. Accepted.
3. It asked that two looks never overlap while another machine does not answer. Done: a look that finds one still running returns, and the next one reads everything again.
4. The line carries no count, so one outage stays one line. A line that the limit on notices held back, or that failed, is raised at the next look. An owner who chose quiet gets none.
5. It asked what holds a repeat back after a restart, also for a line that was closed, and wanted proof with the real store. Three faults around a restart were found and repaired: the memory of lines that went out was lost, the line was closed before the lead was known, and a machine not yet heard from counted as silent. The case with the real store, closed by the owner and opened anew, is the proof.
6. The change was later moved onto the newest release. A program compared all added and removed lines file by file: all the same. The reviewer did not read it a second time.
7. It was moved once more, onto a newer release, on 30 December 2026. The same comparison: all lines the same. The head compared before is 9504dcc42d1c4d16e725d0859065930a35b0c971.
