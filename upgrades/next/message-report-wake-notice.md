# Explain Reports That Do Not Wake A Conversation

<!-- bump: patch -->

## What Changed

When a message marked as a report waits for a conversation, the sender is told that reports do not request a start. A request for work should omit the report mark. Delivery notices remain quiet.

## What to Tell Your User

Nothing to do. If I accidentally mark a work request as a report, the response now explains why it did not start the conversation.

## Summary of New Capabilities

None. This corrects an unclear explanation.

## Evidence

One work instruction on December 26 waited for an idle conversation until its retries ended because it was marked as a report. A comparable unmarked instruction started its conversation. On old code with the final tests, three assertions failed because the explanation was missing. With the correction, 14 unit, 33 integration and 7 end-to-end checks passed. No deployment is claimed.
