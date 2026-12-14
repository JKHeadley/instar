<!-- bump: patch -->
## What Changed

When a conversation is resumed under another login, Claude Code asks which account it belongs to. Instar answers by choosing "Copy to <login> and continue". It used to give up the moment one screen read failed after an arrow key, which happens while a long conversation is still painting. It now reads the screen again, and tries the answer up to three times as long as it has not yet pressed Enter, before reporting that it could not answer. Every key is still verified before Enter, the answer stays bound to the login the dialog first named, and once Copy has been chosen a failure is reported, never repeated. The report says how many Enters were attempted (none, on Copy, or on Copy and Continue) and never claims they arrived.

## What to Tell Your User

- **Account moves fail less often**: "When I move one of my sessions to another subscription account, it no longer fails just because the screen was still drawing."

## Summary of New Capabilities

None; a reliability fix.

## Evidence

On 13 Dec 2026 a move of the Chief of Staff session failed at this step and was undone automatically. Unit tests cover the repaint case, the bounded retries and the unchanged refusals.
