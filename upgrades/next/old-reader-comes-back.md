<!-- bump: patch -->
## What Changed

When the server and the part that receives Telegram messages (the lifeline) run different main versions, the server refuses the message, the lifeline keeps it on disk and starts itself anew. It may do that three times in 24 hours. Until now a try that was refused, because nobody would have started it again or because a restart was already under way, counted as one of the three. Now only a restart that really ended the old process counts. When messages have still been refused for five minutes, the server starts one session that repairs the lifeline and tells the owner once in plain words, with a link where they can write meanwhile. The notice closes when a message comes through. The lifeline's own line about versions and ingress is gone.

## What to Tell Your User

After an update your Telegram messages come through again by themselves. If they ever have to wait, I tell you once in plain words, repair it, and then answer what you sent.

## Summary of New Capabilities

A restart that did not happen no longer uses up the limit, and an owner whose messages wait hears it once.

## Evidence

- All 95 test files that name one of the changed parts are green on the final text, in one full run of the whole suite joined with main; none of their cases was left out.
- The eight new and changed test files hold 101 cases. They were run three more times on the final text, all green.
- On the old code 9 of these 101 cases fail: three unit cases, two integration cases and four in the end-to-end file. In that file one is the new case; the other three fail because they share its server and find what it left behind.
- The cases of the new notice itself stay green in that comparison, because its file does not exist in the old code and was kept so that the rest could be compiled.
- The types of the whole program are green for both texts.
