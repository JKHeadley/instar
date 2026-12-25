# Waiting is no longer read as a failure, nor a failure as good

**Change class:** correction — corrects: observed: reports of 19, 24 and 25 December 2026 (2d416dac, b2f20604, aab41aa8, 9b981f48, ea74570d) showed that a notice kept on purpose was tried again every hour, that a stop check without an answer was counted as good, and that waiting helper programs were ended as stuck — surface: the notices about missed jobs, the figures of the stop check and the watchdog for stuck commands

These three small changes share no file and are tested together. In each case the program had read a situation wrongly.

Notices about missed jobs go into the attention list, and a filter decides whether they are also sent as a message. Two parts of the server took "keep it in the list" for a failure and tried again every hour. They now understand the answer and look again after a day.

Before an agent stops working, a small model checks whether that is right, and only a few seconds are allowed. When the answer came too late, the figures still counted the call as good. It is now counted as a time-out, with its real cost.

Claude starts small helper programs, for example for a mailbox or for PDF files. The watchdog sometimes took their quiet waiting for a hanging command and ended them. It now leaves them running. Commands that really hang are still ended.

To undo all three, revert the change.

## A notice kept on purpose is not a failure

Your agent has jobs that run by the clock. If one was missed, for example because another computer took over, the server writes a notice for you into a list.

Not every notice is also sent to your phone. A filter decides that, so that you are not disturbed for every small thing. For these notices it says: keep it in the list, do not send it.

Two parts of the server did not understand this answer. They thought: the message did not get through, I must try again. So they tried again every hour, got the same answer, and wrote an error into the log. In one log this stood 795 times.

It is like a messenger who is told "thank you, put it into the letter box, no need to ring". He takes it for a refusal and rings again every hour.

Now the messenger knows this sentence. He notes: it is in the box. After a day he looks again whether the matter is still open.

If the way is really broken, for example because there is no connection, he still tries again after an hour. And if the matter changes, he brings the new notice at once.

What does not change: which notices reach your phone. No new messages come because of this change.

To undo the change, revert it.

## The figures show when the stop check ran out of time

When an agent wants to stop working, a small model looks at it first: is the work really done, or is the agent just giving up? This check may take only a few seconds. If no answer comes in time, the agent may stop, so that nobody hangs.

Every call of the model is counted, so that people can see how well the checks work. The line is written when the model has finished. If the model needed twelve seconds and the check had left after eight, the line still said: finished, all well.

So the figures showed 281 calls and no error, while the log of the same day was full of checks that had run out of time.

It is like a fire brigade that counts every truck that arrives as a success, also when the house had burned down before.

Now the check leaves a note when it stops waiting. When the model finishes later, the counting place sees the note and writes: too late. The cost of the call stays in the line, because it was paid.

What does not change: how long the check waits, what happens when it gets no answer, and which model it asks. A call that never comes to an end still has no line.

To undo the change, revert it.

## Quiet helper programs are not ended as stuck

Claude does not work alone. For some tasks it starts small helper programs: one can read a mailbox, one can open PDF files, one knows a programming language. They run beside the conversation and wait until they are asked.

A second part of the server, the watchdog, looks for commands that hang. If a command runs for a long time and nothing happens, it is ended, so that the conversation can go on.

To the watchdog a waiting helper looked like a hanging command. It ended it. Nobody was told that a connection was missing. In one conversation the mailbox was gone in this way, and a little later the PDF helper as well.

It is like a night guard who sends home everybody who sits still, also the doctor on call.

Now the guard knows the people on call. He knows them by two things together: by the kind of program, and by the fact that Claude itself started them. Only then does he pass by.

If such a helper starts another command and that one hangs, it is still ended. And a command that only has the name of a helper somewhere in its text gets no protection.

What does not change: how long a command may run, and how the watchdog decides about all others.

To undo the change, revert it.
