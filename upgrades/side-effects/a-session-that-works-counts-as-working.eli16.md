# A working session is seen as working, and an ordinary message is no request to pause

**Change class:** correction — corrects: observed: running Codex sessions wrote their record under the folder of their account, while the check whether a session is still working looked only in the default folder, so it always answered no; on 15 December 2026 an overloaded check guessed that an ordinary Slack message was a request to pause; the session stopped and the message never reached the agent; two agents on one WhatsApp number answered the automated notices of each other with more notices, 687 on 9 and 10 December 2026 and about 30 in one chat on 10 December; on 2026-12-25 a test machine refused the release its leading machine was being started on, and no test ran for 52 seconds after that one was ready — surface: SessionManager.isTranscriptRecentlyActive and the pause confirmation in Slack and automated notices in WhatsApp and the exact-version install of a test machine

These four small changes share no file and are tested together.

Before the server closes a session that has run too long, it looks whether the session is still writing its record. For Codex sessions under one of several accounts it looked in the wrong folder. Now a working session is seen as working, and a quiet one is still closed.

If you send an ordinary Slack message while the service is busy, a guess that you meant to pause no longer interrupts your session. Send "pause" on its own to pause a running session directly.

If two of your agents are linked to the same WhatsApp number, the automated notice of one set off the clock of the other, which then sent a notice too. Now an agent recognises these exact words and leaves them alone. Both agents need the update.

A test machine takes only the version that its leading machine says it runs, so during an installation it waits until the leading one is ready and needs 52 more seconds, in which no test runs. An installer on the machine itself can now say that it comes ahead of the leading one. Then a newer version is accepted, never an older one.

To undo all four, revert the change.

## A working Codex session is seen as working

The server closes sessions that have run too long, but not while they are working. To know that, it looks at three things: the screen, the running programs, and the record each session writes. The record is the best sign, because it grows with every step.

For Codex the server looked for this record in one fixed folder. But an agent can have several accounts, and then each session writes into the folder of its account. On the machine where it was measured that was true for every running Codex session. So the server found nothing, every time, and it opened every day folder of the last weeks before it gave up.

Now it asks which folder the session really uses and looks only at the days around its start. If the record grows, the session stays. If it has gone quiet, the session is closed as before.

To undo the change, revert it.

## A guess is no pause

On 15 December a person sent an ordinary Slack message and got a pause confirmation back. The person had not asked to pause. The agent never saw the message, so it could neither answer the question nor carry on with the new information.

The check that looks for requests to pause was overloaded. It could offer a guess, and Slack treated that guess as enough reason to interrupt the session. Telegram already had a further check that distinguished a clear instruction from a possible one.

Slack now uses that same decision. If the check can only guess, the message goes through to the agent. If you want to interrupt a running session directly, send "pause" on its own. A request such as "could you hold on" reaches the agent as a message and does not automatically interrupt the work.

There is still a limit when no session is running. An exact pause word is taken as a command, but there is nothing to pause and you get no confirmation. The rules for an emergency stop have not changed.

To undo the change, revert it.

## Two agents do not set off each other

Two agents can share one WhatsApp number. Each of them sees everything that is written there, like two people who read the same letterbox.

If you write something and an agent does not answer within a few minutes, it sends you a short automated notice: no response yet, you may want to start again. That is useful.

But the second agent saw this notice too. To it, the notice looked like a message from you. So it started its own clock and waited for somebody to answer. Nobody did, because nobody answers a notice. After five minutes it sent a notice of its own. The first agent saw that one and started its clock. And so it went on, all day and all night, hundreds of times.

It is like two alarm clocks that are set off by the ringing of the other.

Now each agent knows the exact words of these two notices. When it reads one, it leaves it alone. If you quote such a notice and ask what it means, that is your own message, and it is answered as always. You still get the first notice when an agent really is silent.

To undo the change, revert it.

## A test machine can take the new release at the same time as its leading machine

Change class: correction — corrects: observed: on 2026-12-25 a test machine refused the release its leading machine was being started on, and no test ran for 52 seconds after that one was ready — surface: the exact-version install of a test machine

Imagine a head cook and a second cook. The second cook works only from the recipe book that the head cook uses at that moment. That is a good rule, because both must cook the same dish.

When a new edition of the book comes out, the head cook puts down the old one and opens the new one. That takes two minutes. The second cook stands there and waits. Only when the head cook calls "I am on the new one" does the second cook start to change books as well. That takes almost another minute, and the kitchen stands still again.

Now the person who hands out the books can tell the second cook: the head cook is changing to this edition right now, change with them. Both change at the same time.

Two things make sure that nothing goes wrong. The edition must be newer than the one the second cook has, and newer than the one the head cook last named. So nobody goes back to an old book by mistake. And only somebody who stands in the kitchen can say it, nobody from outside.

If nobody says it, the old rule counts, word for word.
