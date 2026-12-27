# A complaint put as a question is heard, and a slow learning step gets another chance

## What Changed

The listener recognises a complaint that is put as a question, and tells a standing rule from a request for one task. A learning step that runs out of time goes to the waiting list and is tried again.

## What to Tell Your User

Nothing to do. Nothing changes in how messages are answered.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The wording was measured on stored messages, with the bar fixed before the run. Three cases fail on the state before: the texts of the question in both orders; a timeout that comes back from the real router after the other provider failed too, which now lands on the waiting list; and the timeout error of the adapter. A programming error is still dropped, and the test holds that as well.
