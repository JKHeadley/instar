# The last words of a job are found whatever its folder is called

## What Changed

When the path of a project contained an underscore, a space or another special character, the server looked for the record of a Claude session in the wrong folder. It now names the folder the way Claude Code does.

## What to Tell Your User

If your project folder has an underscore or a space in its name, the closing words of scheduled jobs now reach you, including the ones that ask for your attention.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report (4fc3e854), received on 25 December 2026 at 00:33 Pacific, with the cause read in the source. Two new cases use a path with an underscore and a space. One checks the name of the folder, the other stores a record there and gets the last words of the job back. Without the repair both fail.
