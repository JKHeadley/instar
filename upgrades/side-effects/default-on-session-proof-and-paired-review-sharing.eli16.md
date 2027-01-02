# Cross-machine messages check the receiving session and paired computers share review status by default

When one agent runs across paired computers, two background protections now start switched on instead of waiting for manual setup.

First, before a computer sends a named message to a session on another paired computer, it asks that computer for signed proof of which exact session currently holds that name. If the receiving computer cannot prove a unique running session within five seconds across its addresses, the send fails at once before relay and says so visibly, leaving no copy on the other computer. A slow computer fails sooner because the check shares a five-second total budget. A paired computer still running an older version without this check cannot receive named cross-machine messages from an updated sender until it is updated. Setting multiMachine.messageSessionGeneration.enabled to false restores the earlier sending path immediately without a restart.

Second, paired computers of the same agent now share scrubbed correction review records by default so each computer can see whether a review already exists. Shared copies are advisory context only and never approve a change or authorize work; decisions stay on the local computer that wrote them, and this switch does not create reviews.

Because the previous default saved only dryRun: true with no enabled key in existing settings, updating an agent that has only that one-key block switches it to live sharing between paired computers of the same agent, even if someone wrote that one key by hand. To keep sharing off, set multiMachine.stateSync.classReview.enabled to false. To keep preview mode without copying records, set both enabled: true and dryRun: true.

To undo the change, revert it.
