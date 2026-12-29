# Whoever waits for an answer hears it: after five minutes, and after a mere receipt

**Change class:** correction — corrects: observed: in December 2026 a person who waited longer than five minutes for an answer saw no line at all, because the look at the session hung or the one try to send had failed; and in December 2026 conversations stayed without a result after the agent had only confirmed the message, and nothing was said about it — surface: the notices of the watch over unanswered messages in Telegram and Slack, and the watch over unanswered messages in Telegram and Slack

These two small changes are tested together.

When you write to your agent and it cannot answer at once, you should at least hear that. Until now a stuck check inside the agent could keep even that short line back. Now a separate check looks only at the clock: after five minutes without an answer or any other sign you get one line. If it cannot be posted, it is tried again about every minute, and never sent again when it may already have reached you.

Sometimes an agent confirms your message at once and then gets stuck. Until now that short confirmation counted as an answer, so nobody noticed that you were still waiting. Now the agent keeps watching. While it is working you hear nothing extra. If nothing has moved for ten minutes, you get one line that says so honestly.

To undo both, revert the change.

## Whoever waits five minutes for an answer gets one line

Imagine you ring at a door. Inside, a helper hears the bell and goes to look for the person you want. The helper wants to tell you something useful, so they first look into every room.

Usually that takes a moment. But sometimes a door inside is stuck, and the helper stands there and pulls. You stand outside and hear nothing. Is anybody there? Did the bell ring at all? And behind you more people are waiting, because the same helper looks after them too.

Now a second helper stands right at the front door with a clock. They do not look into any room. When five minutes have passed and nobody has spoken to you, they open the window and say one sentence: I have not answered your last message yet. That is all they know, so that is all they say.

Sometimes the window sticks. Then they try again about once a minute. But before each new try they ask: did you perhaps hear me the last time? If you may have heard it, they do not say it again, because hearing the same sentence twice is annoying. Then they ring your phone instead.

If the person you want comes to the door in time, the second helper stays quiet.

To undo the change, revert it.

## A mere receipt does not end the watch over a message

Imagine you ask somebody in a shop for a pair of shoes in your size. They say: sure, I'll have a look, and go into the storeroom. That is kind, but it is not a pair of shoes.

Until now the shop had a rule: as soon as somebody has spoken to a customer, the customer counts as served. So when the helper in the storeroom was called away, you stood there, and nobody in the shop knew that you were still waiting.

Now the rule is better. A sentence like I'll have a look does not count as served. Somebody keeps an eye on the storeroom door. As long as boxes are being moved in there, they leave you alone, because the helper is at work and you will get your shoes. But if it has been quiet in there for ten minutes, they come to you and say honestly: you were told that somebody would look, there is no result yet, and I have seen nobody working on it.

They say that once and not again and again. And if the storeroom has no window, so that they cannot see in, they say nothing, because they do not want to claim something they do not know. They only write into the shop's book that they could not see.

If you get your shoes, the matter is closed at once.

To undo the change, revert it.
