<!-- bump: patch -->
## What Changed
When your agent reminds you about an open settings question but looks for it in the wrong conversation, the server now says where the question is still open, instead of saying it is gone.

## Why
A settings question asked in one conversation about another was reported to the owner as "closed" about five minutes after it was asked, although it stays open for 30 minutes. The reminder had looked in the wrong conversation, and the answer it got ("ask a fresh question") read as if the question had expired.

## What Stays the Same
Nothing about consent changes: a change still applies only when you answer the question itself. The server names the conversation only while it is still allowed to confirm the change; otherwise, and for a question that is answered or expired, it still says "ask a fresh question". The new answer sends nothing to you and changes no settings.

## What to Tell Your User
If your agent asks you to approve a settings change, it will no longer tell you the question closed when it is still waiting for you.

## Summary of New Capabilities
The reminder answer names the conversation where an open settings question was asked.

## Evidence
Unit test tests/unit/profile-proposal-requests.test.ts: openSourceOf names the conversation of an open question and returns nothing for an unknown, answered or expired one. Integration test tests/integration/topic-profile-routes.test.ts: a reminder without the asking conversation gets 409 wrong-confirm-conversation naming it, sends nothing and creates no new question; a source conversation that lost its verified operator, or cross-topic confirmation switched off, gets the generic answer with no conversation number; an unknown id still gets fresh-proposal-needed.
