# An agent keeps the order of messages and the last progress comparison

**Change class:** correction — corrects: observed: With a message from the app in a conversation, five places took the message with the highest number for the latest one; each fails a test on the program as it was.; A refused reminder erased the comparison with the previous turn, and this led to repeated reports that progress could not be checked although the source was readable. — surface: what the agent remembers of a conversation and project progress assessment

These two small changes share no file and are tested together.

Two doormen hand out tickets, and one of them starts counting at a million. Whoever sorts the guests by ticket number thinks that everybody from that door came last. Now the clock on the wall decides who came first, and only guests from the same ordinary door are still sorted by their tickets.

A teacher compares each essay with the last one. Once a pupil handed in an empty sheet that was sent back, and the teacher compared the next essay with that empty sheet and said nothing could be judged. Now a sheet that was sent back is left aside, and the last real essay counts.

To undo both, revert the change.

## App and Telegram messages count in the order they came

You can write to your agent in the app and in Telegram, and both can belong to the same conversation. Every message has a number. Telegram counts up by one. The app gives its messages much higher numbers, chosen by chance.

Five places in the program took the higher number for the later message. That is right as long as all messages come from Telegram. After one message from the app it is wrong: that one message looked later than everything that followed.

The effect was on what the agent remembers. For a long conversation it keeps a summary and reads the messages that came after it. If the summary ended with an app message, the Telegram messages after it were left out. The other way round, an app message the summary already covered was read a second time. A project chosen in the app could also be passed over.

Now the program looks at when a message came. Two Telegram messages are compared by number as before, because that is reliable. As soon as one of them comes from the app, the time decides. At the same time the place in the record decides. Where there is no such place to look at, the order counts as not known.

Two things stay as they are. If a time cannot be read, the number decides. And where two computers with different clocks write down messages within moments of each other, the order can still be wrong.

## A refused reminder no longer erases the last progress comparison

Your agent can still check project progress after it declines to send a reminder. A permitted reminder is no longer held back by an earlier refused one. You do not need to change anything.

Suppose a project is waiting for a change to be approved. Your agent checks the change, then decides that it is too soon to send another reminder. At the next check it can compare the change with what it saw before.

For example, if the approval arrives before the next check, the agent can see what changed. If approval is still pending, the refusal itself earns no credit for progress. A reminder that never started any work leaves the previous comparison in place once the refusal is recorded. If a restart actually begins or the attempt is later recorded as lost, the agent starts a fresh comparison.

To undo the change, revert it.
