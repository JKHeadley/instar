# Letters between sessions wait, find a sleeping session and get a second try

**Change class:** correction — corrects: observed: on 26 December 2026 sixteen reports between sessions of one agent were given up after five minutes because the receiving conversation was not running; on 26 December 2026 four reports between sessions of one agent were refused at once as sent to nobody although the conversations exist; on 26 December 2026 a letter was typed into a conversation that was just starting and stopped two seconds later, and its second try was given up at once — surface: a report to a conversation that is not running and the lookup of a conversation whose last session record was cleaned away and the second try of a letter that had to wait for its receiver

These three small changes are tested together.

When one work session of your agent sends a report to another one that is asleep, the report now waits for it. It used to be dropped after five minutes.

A letter to a session that has been closed for more than a day is no longer refused as if that session did not exist.

When one work session wakes another one with a letter and the letter gets lost during the start, it is now sent once more.

To undo all three, revert the change.

## A report waits for a sleeping conversation

An agent works in many sessions at the same time, and these sessions write letters to each other. Some letters ask for something. Others are reports: they only tell something, and they ask for nothing.

A letter that asks for something wakes the receiving conversation when it sleeps. A report does not. That is on purpose: nobody should be woken only to hear some news.

But there was a gap. When a report came to a sleeping conversation, it was tried for five minutes and then given up. If the conversation woke after six minutes, the report was gone. On 26 December this happened to sixteen reports in one day. Some of them were more than news: one held a new rule, another asked for a pause.

Now such a report waits. It still wakes nobody. When the conversation runs again for any other reason, the report is delivered with the next check, within about 15 seconds.

It does not wait for ever. Every letter already has its own time limit, and that limit now decides. A handoff waits up to eight hours, a request up to two hours, an info or a question up to thirty minutes, and a response up to fifteen minutes. If the conversation has not run by then, the report ends, and the sender is told why. If the sender has no running session at that minute, nobody hears it; that gap is known and is handled in a later change.

A conversation that was closed on purpose is treated the same way. The report does not open it again. It waits, and then it comes back with the reason.

A report can arrive late, and its news can be old. The letter shows its date.

There is no new setting. To undo the change, revert it.

## A conversation is known by the topic list too

An agent works in many sessions, and these sessions write letters to each other. A letter carries the name of the conversation it is for.

To find out who has that name, the server looks at its session records. Running sessions are there, and finished ones too, but the finished ones only for a day, and only the newest fifty. Every restart adds dozens of new ones. So the record of a conversation that sleeps can disappear within hours.

After that, a letter to it was refused at once: no session holds this name. That is the same answer as for a name with a typing mistake. On 26 December this happened to four letters, although both conversations exist.

There is another list. It holds every topic and the name of its session, and it survives restarts and clean-ups. The change asks that list too, but only when there is no session record for the name. Exactly one topic must have exactly this name. If the name stands there twice, or not at all, the letter is refused at once, as before.

What happens then depends on the letter. A report waits until the conversation runs again, within its own time limit. An ordinary letter is tried for the usual few minutes; then its sender is told. It starts nobody, because without a record nobody can say whether the conversation was closed on purpose. So whoever needs work done there still has to start the conversation. Conversations in Slack and in the app are not in this list; for them nothing changes.

The letter can only reach a session of the same topic. If another conversation later carries the same name, it does not get the letter.

There is no new setting. To undo the change, revert it.

## A letter that waited gets its second try

An agent works in many sessions at the same time, and these sessions write letters to each other. When the receiving conversation sleeps, a letter that asks for something wakes it. The letter waits until the session is ready and is then typed in.

After a letter was typed, the program checks whether it was really read. It looks into the receiver's own record. If the letter is not there after five minutes, it is typed once more.

For letters that had to wait first, this second try did not work. Every letter has a few minutes for its tries. The clock started when the letter began to wait, and it kept running. When the second try was due, those minutes were already used up. So the letter was given up at once, and nobody was told.

On 26 December this happened for real. A letter woke a conversation and was typed in while the session was still starting. Two seconds later that session stopped, and a new one took its place. The new one had never seen the letter. The second try, five minutes later, would have brought it. Instead the letter ended. The receiver found the task only because it also stood in a list of open orders, and it looked the letter up itself.

The change is one line. When a letter is marked for its second try, the old clock is thrown away. The letter is now typed once more; if it is not read after that, the sender is told.

The second try depends on the record of the session that was given the letter. If the letter stands there, it is not typed again. In two rare cases a receiver can see a letter twice: in the few seconds between the check and the second try, as with every letter today, and when that session has ended and the new one found the letter by itself. Then it reads the same text twice, and nothing is lost.

One rare case stays. If the second try itself cannot be typed, ten times in a row, the letter ends without a word to the sender. That was not seen in the last seven days.

There is no new setting. To undo the change, revert it.
