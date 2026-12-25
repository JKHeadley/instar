# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

`GET /git/status` has one more optional field, `backupWarning`. It is present when backup is switched on and no copy can go out: git tracking is not initialized, no remote repository is connected, or the agent's folder is a source checkout in which the built-in backup does not run. A project repository with a remote gets no warning, and a failed local read adds none.

## What to Tell Your User

If your backup is switched on but nothing can be sent, I can now see that and tell you what is missing. Nothing changes for a backup that is connected.

## Summary of New Capabilities

The backup status names the reason why no copy goes out.

## Evidence

On 24 December 2026 the built-in backup of one agent was switched on and refused to start at both server starts of that day, and the status answer gave no hint. On the code before, three of the four route cases fail; with the change all four pass, together with 124 unit, 121 integration and 59 end-to-end cases around them.
