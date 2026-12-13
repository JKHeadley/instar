<!-- bump: patch -->
## What Changed

The merge watcher reports the first incomplete pull request listing to the existing Attention hub. The alert identifies the page and pull request when available.

## What to Tell Your User

If automatic merges pause, check Attention for a listing error. The same alert stays open while the read keeps failing and clears when the watcher reads the whole list again.

## Summary of New Capabilities

The watcher reports a failed listing before repeated failures can pause further checks. Your existing notification preferences still apply.

## Evidence

The wiring, HTTP and lifecycle tests cover a malformed pull request on a late page, repeat failures, a direct handoff read and recovery on a complete listing.
