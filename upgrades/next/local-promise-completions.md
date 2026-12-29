# Local reports count the latest delivery of a promise

## What Changed

The local record starts by default unless the owner has chosen otherwise. A later delivery moves the completion time forward without adding a second completion.

## What to Tell Your User

Your agent now counts each completed promise once. If a promise is reopened and delivered again, the local report uses the latest delivery time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The restart test replays a completion recorded while the service was offline. The live test checks that the later delivery replaces the earlier time without duplicating the count. Configuration tests cover defaults and explicit choices across two updates.
