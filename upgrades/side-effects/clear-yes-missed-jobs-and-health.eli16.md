# A yes must be clear, a missed job runs once, and failing jobs ask nothing of the owner

**Change class:** correction — corrects: observed: a test on the released code counted the answer I don’t approve as a yes, daily jobs set to run-once did not run after the lead of an agent went to another machine and came back, and the list “Needs you” showed failing jobs that the owner cannot repair — surface: the typed answer to the list of unbuilt work and to the list of accepted test coverage, the record of missed job times after a takeover, and the lists “Needs you” and “Health”

These three small changes share no file and are tested together.

When your agent asks whether planned work may stay unbuilt, only a clear yes counts. One plain yes still counts at once, and every other answer is read for what it means. “I don’t approve” or “ok, but wait till Friday” is not a yes, and the question stays open.

Some jobs may run on one computer only. If another computer led at the time of the job, nobody ran it. Now such a job runs once, a little late, after the computer leads again. Jobs that may run on more than one computer stay as they are.

When scheduled jobs keep failing, the message now stays under “Health” and no longer stands among the things that need you. Repairing a job is work for your agent, not for you. The number of failures is still counted and shown, and your agent is told as before.

To undo all three, revert the change.

## Only a clear yes approves

When Echo works alone on a long task, it sometimes writes a plan that it does not build. It may stop only when everything is built or when the owner says that the rest can wait. So Echo sends the owner a list and asks.

The owner can answer in their own words. Until now Echo only looked for a word like "yes" or "approve" in the answer. But "I don't approve" also has the word "approve" in it, and Echo took it for a yes.

Now a single plain yes still counts at once. Every other answer is read for what it means by a language model. "I don't approve", "yes, but not yet" and "ok but wait till Friday" are not a yes. "Ok, go ahead" is one. If Echo is not sure, or if the model cannot be reached, nothing is approved and the question stays open.

The same rule now holds for a second question, about gaps in test coverage that the owner may accept.

To undo the change, revert it.

## A job bound to one machine runs its missed time once

Echo does some work at fixed times, for example once a day. Several computers can share this work, and one of them leads. If the leading computer goes away, another one takes over.

Some jobs may run on one computer only. If that computer was not leading at the job's time, nobody ran the job. When the computer led again, Echo only wrote down a question about it, and the work of that day was missing.

Now such a job runs once, late. First Echo writes down that it is about to run the job. Then it waits five minutes, so that the computer has settled, and starts the missed jobs one after another. If the same thing happens again, the note shows that the job was already started, and it is not started a second time.

Jobs that may run on more than one computer stay as they are, because another computer may have done them already. A job that is paused, switched off or set to "skip" does not run late.

To undo the change, revert it.

## Scheduled jobs that keep failing no longer ask the owner to act

Your agent has jobs that run on their own, for example a small clean-up every night. Sometimes such a job fails several times in a row.

Then a line appeared among the things that need you: "Scheduled jobs keep failing". You looked at it and could do nothing. It is like a note on your desk: "The boiler in the cellar is rattling", although the caretaker is the one with the tools.

Now this line stays where it belongs, under "Health". There you can still read it at any time, with the number of failures. But it no longer lies among the things that wait for your yes or no.

Nothing is hidden. The number is still counted, the health page still shows it, and your agent is still told as before. Only your own list gets shorter by one thing that was never yours to do.

To undo the change, revert it.
