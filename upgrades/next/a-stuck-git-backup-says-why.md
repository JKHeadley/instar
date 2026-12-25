# A stuck git backup says why git does not go back to the branch

## What Changed

When the backup into git stands still because the folder is on no branch, the notice now says why git refused and what to look at.

## What to Tell Your User

Nothing to do. The notice stands in the fault list your agent reads itself; it now has the reason it needs to act.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Four reports between 18 and 25 December 2026 from one agent. One counts 10 such notices, a later one 16, the newest five more; the counts may overlap. All carry the same sentence. New tests with a real git: a changed file that the branch also changes; neither main nor master exists; main is open in another folder; a lock file in the way; and a clean folder that still goes back by itself without a notice. The first four fail on the code of today. They also check that no file name and no folder name stands in the notice and that the changed file stays as it was.
