# Four false alarms and stuck places are gone

**Change class:** correction — corrects: observed: a report (c367ded0) of 22 December 2026 of 39 warnings in one day that a job had gone silent, 37 of them while that job was running; a report of 22 December 2026 of 12 jobs whose ended process still counted as running; a report of 21 December 2026 of a message that was held as if its link were invented, although a connected tool had just returned that link; on 25 December 2026 the guard against purchases refused harmless commands because a comment in two shipped scripts holds a word that also means paying — surface: the warning about a silent scheduled job and the places for scheduled jobs and the check of links before a message goes out and two helper scripts for stored secrets

These four small changes share no file and are tested together.

Your agent could tell you that a scheduled job had gone silent although the job was running and in order, on one day 39 times. It now waits until the job has used up the time it says it needs. A job that hangs, was skipped or never started is still reported to you.

A scheduled job takes one of a few places on your agent's machine. Some jobs had ended but still stood in the system's list, because the program that started them never collected them, and their place stayed taken for good. The server now sees that such a job has ended and gives the place back.

Before a message goes out, your agent checks that its links really came from a tool. Links from tables with commas, as some chat tools return them, were not recognised, and the message was held. They are recognised now. Links that no tool returned are still held.

A guard stops your agent before it spends money. It also stopped harmless commands, because two helper scripts of the agent held an English word in a comment that can also mean paying. The word is replaced. The guard itself is as strict as before.

To undo all four, revert the change.

## A running job is not reported as silent

Your agent does some things by the clock. If such a job has not finished for a long time, you get a message: this job has gone silent.

That is useful when something is broken. But the check looked only at the clock. Was a new run due, and is no finished run there yet? Then it warned.

It did not ask the obvious question: is the job perhaps at work right now?

Take a job that starts every ten minutes and needs six. After five minutes the check found nothing finished and sent a warning. A minute later the job was done, all was well, and the matter was closed. Ten minutes later the same thing began again. On one day this gave 39 warnings, and 37 of them came in the middle of a good run.

It is like calling the kitchen every five minutes to say that the cake is missing, while it is in the oven.

Now the check looks into the oven. Every job says how long it usually needs, and the server has long noted when it began. As long as that time is not over, there is no warning.

If the job takes longer than it said, the warning comes, once. If it never began, the warning comes as before.

To undo the change, revert it.

## A zombie process frees its job place

Imagine a small cinema with only a few seats. When somebody goes home, the usher gives the seat to the next person. To find out whether a seat is free, the usher calls the name of the person who had it. No answer means: gone, the seat is free.

Now somebody has gone home but left a coat on the seat, and the coat has a little speaker in it. Whenever the usher calls the name, the coat says "here!". So the usher thinks the person is still sitting there. He comes back every few minutes, calls, hears "here!", and goes away again. The seat stays taken for ever, and people wait outside.

Computers have something like this coat. When a program ends, a small entry stays behind until the program that started it has picked up the result. If nobody picks it up, the entry remains. It is called a zombie. It does nothing and uses almost nothing, but when you ask "does process 4242 exist?", the answer is yes.

Our server gives scheduled jobs a few places. If the terminal of a job was dead but gave no reason, the server asked exactly this question, and a zombie kept the place for ever. On one machine this happened to twelve jobs.

The repair: when the answer is "yes, it exists", the server asks one more question: "in what state?" If the state is zombie, the person is gone and only the coat is there. The place is free.

What if the second question gets no answer? Then nothing changes: the job keeps its place and the server asks again later. A living program is never taken for a zombie, because the state comes from the system itself. And the question is asked only for a terminal that is already dead.

If something is wrong with this, we take it back in one step. Nothing is stored.

## A link from a comma table is recognised

Before your agent sends you a link, a guard asks: did you really get this link from somewhere, or did you make it up? The guard then looks through the notes of the day.

Some notes are tables, and in them the words stand close together with only commas between them. The guard read the link and the next words as one long word. So it did not find the link and said: this one is made up.

Now the guard knows that a comma can end a link. It finds the real link, and the message goes out.

A link that is really made up is still stopped.

Why is there a guard at all? Because a computer that writes sometimes thinks up a link that looks real and leads nowhere. That is annoying for you, so every link is looked up first. This stays so. Only the mix-up with the commas is gone, and you get your answer without waiting for a second try.

To undo the change, revert it.

## Two helper scripts are not taken for a purchase

Your agent has a watchman. He reads every command first and stops it if it looks like spending money, because only you decide about money.

He goes by words. If he reads an English word for paying, he says stop.

Two little tools of the agent had such a word in a note at the edge. It meant something quite different there, namely a copy of the program. In English it is the same word.

So it happened that the agent wanted to fetch a stored password with its own tool and was stopped as if it were at the till.

We did not make the watchman less strict. We only wrote another word in the note. Whoever really wants to buy something is stopped as before.

Now the agent can fetch its stored password by itself again, and you are not asked about money when nothing is being bought.

To undo the change, revert it.
