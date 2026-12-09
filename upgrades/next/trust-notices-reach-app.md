<!-- bump: patch -->
## What Changed
The short notices the trust settings send the owner now reach the Instar app as well as Telegram. These are: an approval that was not applied in time and is cancelled, trust settings put back to the last level the owner approved, and agent cards asking again after the setting was changed. Before, they went only to the owner's private Telegram chat, so an owner who uses only the app never saw them, and an agent without Telegram dropped them. Each notice now appears once on the app's attention list with one phone notification, and Telegram gets the same message as before. Sending the same notice again refreshes its one entry instead of adding another. If one channel fails, the other still gets the notice and the failure is logged.

## What to Tell Your User
"If I cancel an approval that could not be applied in time, or put a trust setting back to the level you last approved, you will now see it in the Instar app too, not only in Telegram."

## Summary of New Capabilities
No new route or setting. Trust-journey owner notices appear on the attention list (`GET /attention`) with category `trust` and buzz paired phones once, alongside the unchanged Telegram private-chat message.

## Evidence
The end-to-end test `tests/e2e/trust-owner-notice-app-alive.test.ts` runs the real server wiring: the notice lands on the attention list, sends exactly one push, and the record-only row never posts to Telegram, including a notice raised during boot before the server exists. Unit tests in `tests/unit/trust-journey-owner-notices.test.ts` cover an app-only owner, Telegram plus app each receiving one copy, and either channel failing while the other still delivers. Closes CMT-2662.
