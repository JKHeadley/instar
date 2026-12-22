# The server can use its own GitHub program

## What Changed

The server looked for the GitHub program `gh` in two fixed Homebrew folders before anything else, so an agent could not give it another one. It now tries an executable `~/.instar/gh-program/<agent>/gh` first, where `<agent>` is the name of the folder that holds the agent's `.instar`. Scripts the server starts with the same environment find that program first too. Without that file the order is unchanged.

## What to Tell Your User

Nothing changes unless you ask for it. If one machine has a bad network line, I can let its server reach GitHub another way, without a restart.

## Summary of New Capabilities

An agent's server can use its own GitHub program, placed at `~/.instar/gh-program/<agent>/gh` in the home folder. Other agents on the same computer are not affected.

## Evidence

On 2026-12-22, three rounds of two reads were made both ways at the same moment. Over another machine's line all six took 0.7 to 1.9 seconds. Directly, four took 9 to 12 seconds and two failed. Unit tests cover three cases: a program placed for this agent is used first; with none the usual order holds; one inside the project, or placed for another agent, is never used. The change has not yet run on a live server.
