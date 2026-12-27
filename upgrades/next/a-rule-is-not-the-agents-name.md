# A rule on top of AGENT.md is not taken as the agent's name

## What Changed

The update writes the agent's name into CLAUDE.md and takes it from the first title in AGENT.md. A title of more than 40 characters is a sentence, for example a rule put on top of the file, and is no longer taken as the name; the project name stands instead. A wrong name already written is put right by the update itself. A line `**Name**: ...` in AGENT.md counts as before.

## What to Tell Your User

If you put a rule at the top of my identity file, I no longer mistake it for my name.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented names: a long rule on top gives the project name; 40 characters count as a name and 41 do not; a name with a bracket stays; a name line counts whatever the title says; an update puts right a guide that already carries the rule.
