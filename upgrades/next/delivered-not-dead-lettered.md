# A delivered message is archived, not dead-lettered

## What Changed

At the end of a message's lifetime (8 hours by default), a message that was delivered into its session, and a sender's copy that the receiving machine acknowledged with a signed receipt, now move to an `archive/` folder (kept 30 days) instead of the dead-letter folder. Before, both landed in dead-letter because sessions rarely mark messages read and the sender never learns about delivery, so delivered messages looked lost. Real non-delivery still goes to dead-letter with the same alerts, and an archived message id is still recognised as a duplicate.

## What to Tell Your User

Nothing changes in how messages are sent. The dead-letter folder now holds only messages that really did not arrive.

## Summary of New Capabilities

- `archive/` folder for messages whose life ended normally.

## Evidence

- `tests/unit/delivered-not-dead-lettered.test.ts`: delivered and relay-acknowledged copies archived with their phase; never-delivered copies and queued messages dead-lettered; a look-alike reason not trusted; archive pruned at 30 days.
