<!-- bump: patch -->
## What Changed

Recognize the second exact spelling of the existing create operation under the same policy.

## What to Tell Your User

An agent creating a personal reminder can use either spelling sent by the connector. A missing default permission alone no longer triggers a private approval prompt for the second spelling.

## Summary of New Capabilities

Reading and editing schedules, explicit restrictions and ownership rules stay unchanged.

## Evidence

9 focused tests passed. A prefix match would include edits to an existing task. Both spellings are compared literally. Tests keep peek and update governed under both prefixes.
