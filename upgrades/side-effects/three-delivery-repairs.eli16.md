# Three small repairs of saving and delivering

**Change class:** correction — corrects: observed: in December 2026 saving the learning archive stopped one server 634 times in five days, 12 messages between sessions of one agent were lost in eight days because the receiver had restarted, and three outgoing Telegram messages arrived up to 71 seconds late because a permit of 250 milliseconds had run out — surface: the notes about visits between machines, the choice of the receiving session, and one fresh permit inside a send

These three repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve all three.

## A visit note no longer rewrites the learning archive

**What this is about.** An agent that runs on several computers keeps an archive of what it has learned and done. The computers ask each other for new records about every 15 minutes, so that nothing is lost if one of them breaks.

**What went wrong.** After each visit the server notes when it may ask that computer again. This note was kept inside the archive. So for one short note the server rewrote the whole archive, 880 kilobytes, twice per visit, and could do nothing else meanwhile. From 18 to 23 December this stopped the Studio's server 634 times for more than 0.2 seconds. Together that was 404 seconds, and the longest pause was 5.1 seconds.

**What already exists.** In December an earlier repair stopped visits that came every few seconds and stopped rewriting when a page brought nothing new. The notes themselves were still written into the archive.

**What is new.** The notes have a small file beside the archive. A visit that brings nothing new changes only that small file. New records are still saved in the archive first, just as carefully as before.

**What happens at the update.** The server reads the old notes from inside the archive until the small file exists. A computer that was not to be asked yet, or was given up after six failures, stays that way.

**What if the small file is lost or damaged.** The server goes back to the last notes inside the archive. That costs one extra visit to a computer that answers. No record is lost.

**What stays the same.** What the computers send each other does not change, so an old and a new version understand each other.

**What there is to decide.** Nothing. Undoing the change makes the old version read the last notes inside the archive.

## A message reaches a Telegram topic that restarts just after it was sent

An Instar agent works in many sessions at once. Each Telegram topic has its own session, and the sessions write messages to each other, for example "the test may start at nine".

From time to time a session is restarted, for instance to move it to another account. The conversation goes on, but for the computer it is a new session. Until now there was a strict rule: a message is never given to a session that started after the message was written. The idea was good. A brand-new session might not know what the message is about, and text that has been typed cannot be taken back.

But the rule also hit a session that only restarted. Someone writes a message, the receiver restarts one second later, and the message is refused although the same conversation is back. After about five minutes the computer gave up and told the sender, who had to write again. In eight days this happened to 12 messages on one computer.

Now there is one exception. If the topic already had a session before the message was written, the next session of that same topic may take the message. The computer looks up which topic the name stood for at the time of writing. If the name belongs to another topic by now, the message is still refused.

What stays the same: a message for a finished job never goes to the next job. If two sessions could be meant and neither has the exact name, neither gets it. A session without a topic number gets no exception, and that includes conversations in the phone app. The waiting time is still about five minutes, and a message is typed only once.

One thing to know: the earlier session may already have ended when the message was written. It is enough that the topic had one. And if the record of the earlier session is gone, the message is refused as before.

Nothing is stored or converted. To undo the change, revert it.

## A reply is not held because the server stood still for a moment

Before the server sends a message, it asks for a permit. The permit is good for a quarter of a second. That is on purpose: it makes sure that only the right machine sends, and only at that moment.

But sometimes the server stands still for a second or two because something else keeps it busy. Then the permit runs out before it can be used. The message was perfectly fine, and so was the network. It was held anyway, and the session was told "held". A little later it went out by itself.

On 23 December this happened to three messages in an hour and a half on one server. They arrived 8, 38 and 71 seconds late.

Now the server simply asks for a new permit, once. The new permit goes through all the same checks. If that one runs out too, the message is held as before, so the delay becomes rarer but may not go away. A message is never sent twice, because the sending itself starts only after a permit was accepted.
