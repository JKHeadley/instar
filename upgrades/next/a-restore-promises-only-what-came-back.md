# After a restore the agent promises only what came back

## What Changed

After a restore from GitHub the agent no longer says that all its memories are back. It says what came back, what the copy usually leaves out, and where to look for it.

## What to Tell Your User

If you restore an agent from GitHub, keep the old machine and its backups until you have checked that nothing is missing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read in the code on 25 December 2026: src/core/GitStateManager.ts (DEFAULT_GITIGNORE) and src/commands/init.ts:1260 leave out .instar/state/, config.json and secrets/. src/monitoring/CommitmentTracker.ts:689 keeps the promises in .instar/state/. src/core/FileClassifier.ts leaves out topic-memory.db. No real restore was made. Four new cases. Two fail without the change: nobody is told that everything came back, and both greetings name what is left out and where to look. Two pass before and after: there are two greetings, and the ignore list of the code really leaves out what the sentence names.
