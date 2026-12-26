# Records and notices say what really happened

**Change class:** correction — corrects: observed: on 26 December 2026 npm took version 0.1.3 and the commit that records it on main was refused one second later, as on 20 October 2026; from 23 November to 25 December 2026 the automatic low-disk notice asked its reader 129 times to type a command; on 26 December 2026 the record of the silent folding trials held not one finished trial; the notes of the three that had begun were valid but arrived cut to their last 200 characters — surface: the publish workflow of threadline-core and the words of the low-disk notice and the silent trials for shortening a long conversation

These three small changes share no file and are tested together.

A small part of Instar is also published by itself on npm. If another change landed in the same second, our own project kept the old number, and the next publish tried a number that was already used. Now the job looks which number is higher and counts on from there.

When a disk runs low, a notice says how much is free. It also asked its reader to type an exact sentence, often on a phone. Now it says how much can be cleared and what is off, and that you can ask there to know more. The warnings are as many and as early as before.

A long conversation is expensive, because all of it is read again at every step. Silent trials are to show whether it can be shortened without losing a decision. They never finished, because they received only the end of the note they had asked for. Now they read the whole note. No live conversation is shortened.

To undo all three, revert the change.

## A publish of threadline-core counts on from the number npm already has

Threadline is how agents talk to each other. A small part of it, threadline-core, is also published by itself on npm, the public shelf for such packages, so that other programs can use it.

Every version there has a number, and a number can be used only once. A small job does the publishing. It sends the new version to npm first, and then it writes the new number into our own project.

Between these two steps something can go wrong. If another change of ours lands in the same second, the project refuses the note, because it has just moved on. Then npm has version 0.1.3, and our project still says 0.1.2.

That is harmless on that day. But the next time the job looks at both numbers, sees that they differ, believes a person has set a new number by hand, and tries to publish 0.1.2 again. npm refuses, and nothing is published until somebody repairs the number. This happened on 20 October and again on 26 December.

Now the job looks which number is higher. If npm is ahead, it counts on from npm's number. In our example the next version is 0.1.4. If a person really has set a higher number by hand, that number is used, as before.

If the note cannot be written, the job still reports a failure, because something really was refused. But nobody has to repair the number by hand any more: the next publish does it.

One thing stays as it is: until the next publish our project goes on saying 0.1.2. Nothing else reads that number.

## The low-disk notice asks nobody to type an exact command

Every computer that runs an agent watches its own disk. When space runs low, the agent writes a notice: how much is free, how fast it shrinks, what was cleared and which folders are biggest.

The notice also asked for something. If automatic cleanup was off, it said: to clear this space, reply with these words. If the cleaner for finished work copies was off, it said: I can turn it on if you ask. So a warning became a small task for the reader, who had to type an exact sentence, often on a phone.

Now the notice tells how much can be cleared, and that automatic cleanup or the cleaner is off or only in preview. Where the two caches can be cleared, it says that you can ask there if you want to know more. It asks for nothing, and no exact sentence is needed. It does not say this about the finished work copies.

The warnings are as many and as early as before. Nothing is deleted that was not deleted before, and no setting changes.

To undo the change, revert it.

## Silent folding trials read the whole answer

A long conversation costs a lot, because the agent reads all of it again at every step. One day it may be shortened. Before that, silent trials have to show on real conversations that nothing you decided gets lost.

In such a trial the agent is asked for a note about what is done and what is still needed. The trial then waited for the end of the agent's turn and took the note from the message that reports this end. That message carries only the last 200 characters, enough for other uses. A note has several thousand. So the trial always found half a sentence and gave up. So none ever finished, and nobody was told.

Now the trial reads the note from the file in which the conversation stands. It takes only a note written after the question.

It also began too rarely. It looked at the agent in the very second its turn ended, while the closing steps still ran, and mostly found it busy. Now it waits 75 seconds and then looks whether the agent is still at rest. If that late look fails with an error, the server writes one warning and goes on; without this it could have stopped. Because trials can now really run, at most ten begin in a day: each one costs a working agent some time.

What this does not do: no live conversation is shortened, and nothing is shown to you. Whether the trials find a loss is not known yet. To undo it, revert the change.
