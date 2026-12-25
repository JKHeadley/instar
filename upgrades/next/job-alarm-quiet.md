<!-- bump: patch -->
## What Changed

A job anomaly push that the quiet-by-default gate records counts as settled. It is no longer retried hourly and no longer raises the "could not be delivered" item. A critical reason that was kept quiet gets one low attention item, and disk reasons name the disk steward as owner.

## What to Tell Your User

I no longer report that a job alarm could not be delivered when it was only kept quiet, as you chose.

## Summary of New Capabilities

None. This corrects how an existing answer is read.
