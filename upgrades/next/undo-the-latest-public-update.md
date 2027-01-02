# The release team can undo the latest public update the same day

## What Changed

The release workflow can put the npm tag “latest” back on the release it just replaced, even on the same day. The target still needs proof of its origin and a signature check.

## What to Tell Your User

You can keep your update settings. If you already installed a faulty update, changing the public version alone leaves your installation unchanged.

## Summary of New Capabilities

The release team can restore the version recorded just before the latest forward move. No agent setting is needed.

## Evidence

Without this change, the decision rejects the recorded previous version even on the day of the move. The check that spans midnight also expects the forward record to name both versions, while the old script returns only the tag name. The cases cover undo on the same day and later, a wrong target, missing history, disagreement with the registry and missing proof of origin. They also check that a second undo is refused and a forward move must wait until the next California day.
