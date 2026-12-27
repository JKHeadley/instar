# One-time requests are not kept as wishes, and missing measurements are named

**Change class:** capability — ladder: not applicable: removes an optional review without adding a new switch

These two small changes share no file and are tested together.

An optional review could treat a request made for one occasion as a lasting preference. That review is gone, for new and for older messages. Saved preferences stay.

A report on new features put "never measured" and "measured, and it was zero" under one heading. Now it says when use was not measured.

To undo both, revert the change.

## A passing request no longer becomes a lasting preference by an automatic review

Suppose you ask your agent to keep an answer brief because you are about to leave. It helps if the answer is short today. It would be a mistake to make every answer short from then on.

An optional review asked two models to decide whether a request should become a lasting preference. The same review looked through older notes. Even when the models agreed, they could miss a limit in the original request or a change you made later.

That automatic review has been removed. Your agent can still learn from repeated corrections. A reader can also select an exact sentence you wrote, even if you said it only once. The agent checks that sentence against the original message before using it.

Preferences that were already saved keep their dates. If a preference belonged to a particular conversation, it still does. Nothing in this update deletes an earlier preference or changes what you wrote.

To undo the change, revert it.

## The growth report says when use was not measured

A feature reaches its review date. You want to know how often it ran before you decide what to do with it. There are two ways a report can lack evidence that it reached its target.

The first is a real count. For example, the agent watched for a week and saw the feature run zero times. That tells you something about the week. The second is a missing count. If nobody measured how often the feature ran, it could have run every day.

The report used to put both cases under the same heading. Now it says when use was not measured. When the report describes several switches together, it tells you how many had no measurement.

The review date and the target have not changed. A feature still needs evidence before it can move ahead. The new words do not trigger an extra report. The agent remembers which reporting period it already covered, even if the words change.

To undo the change, revert it.
