# A promise is tied to the request it really belongs to

## What Changed

When the agent answers, its reply is read for promises, and each promise is filed under a request. Three things are new.

The reading now sees which requests the last message before the reply was about, so a short "on it" finds its place. It goes through the reply sentence by sentence and gives each promise to the request that asks for exactly that work. And it uses the capable model, with at most 60 seconds. Without an answer nothing is filed, and the reply is tried again later. A smaller model never steps in.

A reply is no longer filed under a request that came after it.

Old replies with open requests are read once more, at most one every half hour and only in the first half of the daily allowance. That takes about a week. The first verdict stays in the record.

One reading counts about ten times as much against the daily allowance as before. On a very full day the allowance can run out, and then new messages are read the next day.

## What to Tell Your User

Promises your agent makes are now filed under the request they belong to, so a request is less likely to look late for work that belongs somewhere else. Older ones are sorted again over about a week. A few promises may not be linked to any request.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation, a recorded task of the project that owns the follow-through of requests: the first 50 new ties are read the same way, and more than 3 wrong ones bring the change back to its builders. About ten days later the wrong ties found before are read again; at most 4 may still be wrong, and the lost right ones are named beside them. Measured on 30 December 2026, before the code was written, with the same words and the same model: both ways read the same real replies. A session that did not write the change judged the new ties without being told which way made them; ties it had judged before kept that judgment. Many ties were wrong before, and far fewer are wrong after. The price: some right ties are no longer found. With one reader this shows a clear direction and no fine measure. Nineteen cases fail without the change, each on a comparison. They hold the mark for the last message, the two sentences, the single call to one provider, the deadline, a later request that is kept out, the second reading with its pace, and the first verdict that stays. They also hold a sentence about a closed request, which never moves to an open one by being unseen, and a record that changes while the model answers.
