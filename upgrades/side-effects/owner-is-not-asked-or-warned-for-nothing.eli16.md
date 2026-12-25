# The owner is not asked or warned for nothing

**Change class:** correction — corrects: observed: between 2026-12-18 and 2026-12-25 owners were warned daily about a job that is switched off on purpose, asked again about a project they had marked Done, and shown a failed job for an unchanged dashboard link, and one approval request could not be raised on a day without a waiting card — surface: job warnings, Needs you, the daily note, the health page and one approval request

These four small changes share no file and are tested together.

All four are about the same annoyance: the agent bothers its owner although nothing is wrong. It warned every day about a job that is switched off on purpose. It asked again about a project the owner had already marked Done. It called a job failed although the dashboard link was right and simply had not changed. And on a quiet day it could not ask the one question that would spare the owner many small ones.

In each case the agent now looks at one more fact before it speaks: is the job switched off, has the owner answered, is the text the same, is this about new cards only. If that fact cannot be read, it behaves as before and asks or warns.

## No daily warning about a job that is switched off on purpose

An agent runs jobs on a schedule. If a job has not finished for longer than it should, the agent warns its owner that the job is not running. That warning is useful: a job that quietly stops is easy to miss.

One job, the Script Job Supervisor, is meant to look over the other script jobs once a day. It is delivered with every agent, but it is not released yet. A switch in the program holds it off. Each time it is due, the scheduler sees the switch and skips it.

The warning did not know about that switch. It only saw that the job had never finished, so it warned the owner again every day. One agent counted fifteen warnings in fifteen days. The owner could do nothing about it, and people learn to ignore warnings like that.

Now the check asks the same switch as the scheduler. While the switch is off, it says nothing about this one job. As soon as the job is switched on, it is watched like all the others. If it is switched on but held back because something looks wrong, the warning still comes.

Some other jobs also warn although their feature is off. They are not changed here, because their records do not say clearly whether the feature is off or something is broken.

## A project marked Done is not asked about again

Imagine you check the weekly report and mark its card Done. The card disappears. Then you read “Weekly Report is waiting on you.” The project kept a separate reminder, so it asked again even though you had answered.

Now the list and the daily note both check your answer. When you mark the confirmation Done, the reminder goes away on the next refresh. The project remains open. Restoring the card or changing what counts as finished lets you review it again. Other decisions stay visible.

## The approval for agent-only cards can be asked on a quiet day

Agents write work cards for themselves: small jobs that send nothing outside. By the strict rule, every one of these cards waits for the owner's approval. The owner can change that with one approval: "agent cards may start by themselves". For this the server builds a request that lists exactly the cards that would start, and the owner confirms it with Face ID.

The request had an odd condition. It could be built only while at least one card was waiting. On a day with an empty waiting room the server answered "nothing is waiting" and built nothing. But the question is not only about today's cards. It is mostly about all the cards that come later.

Now the request can also be built with an empty list. Then it says so plainly: every new agent-only card starts by itself, none is waiting today, and anything sent outside still asks.

Everything that protects the owner stays. Only Face ID on the owner's own phone can approve it. If a card comes in between the question and the tap, the tap does not count, and a request with the new list is sent. Cards that send something outside always ask, before and after. And the owner can take the approval back on the Work page at any time.

## An unchanged dashboard link is no failed job

An agent has a web page, the dashboard. The link to it stands in a pinned Telegram message. When the agent starts, and again on a schedule, a job writes the current link into that message.

Another part of the agent watches that the same text is not sent twice within a quarter of an hour. That is useful, because nobody wants the same message twice. But it also held back this refresh when the link had not changed. The job took that as an error. So the job counted as failed, again and again, and the health page said degraded, although the right link stood in the message all the time.

The simple repair would be: a held repeat means all is well. But that would be wrong in one case. Suppose the link changes from A to B and a few minutes later back to A. Then A counts as a repeat, but the message shows B. The job would say all is well and leave a dead link standing.

So the agent now remembers which text it last wrote into this message. It is like a note on the fridge that says what is on the board downstairs. Before it writes something else, it throws the note away. Only if the note fits does a held repeat count as fine. Without a note it stays an error, as before.

After the update the old error can come once more, until the link has been written once. To undo the change, revert it.
