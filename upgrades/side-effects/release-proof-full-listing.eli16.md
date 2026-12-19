# A test pass that crosses a release keeps its credit again (plain-English overview)

**Change class:** correction — corrects: observed: on 18 Dec 2026 #4759's pass (17m42s on the M5) was discarded at 19:26:46 PT with merge-handoff-release-proof reason git-delta-unavailable and gitDetail null, because the scratch Git runner cut the 182,433-character upgrades/ tree listing at 65,536 characters, so the local release proof could never credit a pass across a release — surface: Local Verify release proof (scratch tree listing and its diagnostics)

## What this is

Before a tested change lands, our test line checks whether a release landed underneath it. If the only difference is the release itself, the test pass still counts. To check, it reads the list of files in the release folders. That list is now about 182,000 characters long, but the tool that reads it stopped at about 65,000. The check therefore always failed, and every test pass that crossed a release was thrown away. On 18 December a 17-minute pass was lost this way.

## What changes

The check now reads the whole list, up to about 4 million characters, which is room for roughly 18 months of releases. If a list is still cut short, the check refuses it, even when the reading tool reports success. It also writes down why it could not give credit, so the next failure explains itself.

## Why it matters

Test passes that cross a release are credited instead of rerun, which saves the test line many minutes each time.

## How to undo it

Revert the change. Nothing stored needs repair. Because the check is part of the verifier, the undo is installed on the Studio first and then on the peers, the same way as the change.

## Seen before

- **Searched:** the Local Verify release-proof and stale-preview records.
- **Found:** 2026-12-12 (local-verify-stale-preview-proof), the stale merge preview proof; 2026-12-18 (release-local-proof-credit), a pass keeps its credit when a release lands under it.
- **Differs:** those built the proof; this lets it read a release folder listing longer than 64 Ki characters, which it never could.

## What to decide

Nothing for the owner.
