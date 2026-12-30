# Links open again sooner, one note a day for a lasting fault, a last try for letters

**Change class:** correction — corrects: observed: on 29 December 2026 one unchanged fault of the shared conversations was written again and again, for hours; on 30 November 2026 a machine was back on the network at 21:16 and its outside address only at 21:20; after a longer outage the next try comes up to 15 minutes later; one pass over about 220 work copies took 80 to 95 seconds of processor time, ran every hour and once more after every server start, and removed nothing; on 2026-12-29 a letter between two sessions was given up although its receiver had been running again for two minutes — surface: the list of faults that an agent keeps and reads and every link to an agent that is opened from outside and AgentWorktreeReaper.timerPass and a letter reaches an agent whose session comes back within a few minutes

These four small changes share no file and are tested together.

An agent keeps a list of its last hundred faults. One that simply lasted was written into it again and again and pushed the others out. Now the same cause is written once a day, and a new cause is still written soon.

When the network of an agent with a permanent address fails, links to it stay dead until the agent asks for its address again. That could take a quarter of an hour after the network was back. Now it takes about two minutes at most.

Your agent looks through its finished work copies once a day instead of every hour. If many copies are finished on one day, it goes on every hour until they are cleared. What it may remove is the same as before.

Agents write letters to each other. When the session a letter is meant for is just being started again, the server tries for five minutes. Its last look came too early, so a letter could be given up although the session was back. Now it looks once more, half a minute before the end.

To undo all four, revert the change.

## A notice that says the same thing comes once a day

An agent keeps a list of the last hundred things that went wrong inside it. The agent, and whoever helps it, reads that list to find out what needs repair.

One of these faults was about the conversations that several computers of an agent share. While one of the computers did not answer, the agent wrote the same sentences again and again. After some hours the list held little else, and other faults had fallen out of it.

Now a cause that simply lasts is written once a day. Something new is still written soon: a different cause, or a different computer that does not answer. If everything was well in between and the fault comes back, it is written again too, at the earliest a quarter of an hour after the last time.

A second line is corrected with it. The log said that a saved change was waiting, even when nobody had saved one. Now the agent looks first, and says so only when a change really waits.

Nothing changes in the conversations themselves.

## A permanent address opens again within two minutes

An agent can be opened from outside through an address on the internet. When the network of its machine fails, that address goes dead. The agent then keeps asking for it again.

It used to ask quickly at first, after a few seconds, and then more and more rarely: every five minutes, and after the tenth try only every fifteen. That was meant to spare the provider of the address. For the person it meant that the machine was long back on the network while the link still did not open, in the worst case for a quarter of an hour.

There are two kinds of address. A temporary one is new every time, and the provider only gives out so many. A permanent one always stays the same, and asking for it again uses up nothing.

Now the agent waits at most two minutes between two tries for a permanent address, however long the outage lasts. For a temporary one the fifteen minutes stay.

It sends no extra message for this. The links simply work again.

## The cleaner for finished work copies makes one complete pass a day

A caretaker walks through a big house and takes away what nobody needs any more. He walked every hour. And whenever the lights had been switched off and on again, he walked once more. Most of the time his bag stayed empty.

Now there is a book of his rounds. Every hour he looks into it. If the last full round is less than a day old, he sits down again. Switching the lights off and on changes nothing, because the book is still there.

If somebody stopped him in the middle of a round, that round does not count, and he goes again at the next hour. The same holds when his bag was full: then there is more to fetch, and he goes on an hour later until everything is out.

What he may take away and what he must leave has not changed.

To undo the change, revert it.

## A letter gets one more try shortly before the server gives it up

Agents write letters to each other. A letter is meant for one session. Sometimes that session is not running at the moment, for example because it is just being started again. Then the server keeps the letter and tries again for five minutes. If the session has not come back by then, the server gives the letter up and tells the agent that wrote it.

The pauses between the tries get longer each time. The first try comes after a quarter of a minute, the next after three quarters, then after almost two minutes, then after almost four. The pause after that is so long that the next try would come after the five minutes are over. So in the last part of the time nobody looked any more.

That happened with a real letter. The session it was meant for was running again, for two minutes already. But no further try was made, and the letter was given up.

Now the server looks once more, half a minute before the time is over. If the session is back, it gets the letter. If it is not, everything goes on as before: the letter is given up and its sender is told.

Why not after the five minutes? Because the server types nothing once the time is over. This protects against letters that arrive long after they were written, and it stays that way.

No letter is typed twice. The time stays five minutes. There is nothing to set.

For you nothing changes on the screen. Your agents lose fewer letters among themselves when a session starts again.
