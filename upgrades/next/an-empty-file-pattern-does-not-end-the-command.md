# An empty file pattern no longer ends an agent's command

## What Changed

A file pattern that matches nothing no longer ends the whole command when an agent works in zsh.

## What to Tell Your User

Nothing to do. Your agent finds files more reliably. It takes effect in the next session after the update.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Six common command forms in Claude Code on 26 December 2026, in a closed test folder. Before: four gave no answer or a wrong one. With the setting: all six right. A removal, a search and an address with a question mark were then run in bash and in zsh with the setting: the output was the same line for line. Without the setting zsh refuses the address. Two cases, one per hook. Each runs the real hook, lets a real shell read the file it wrote, and counts files with two patterns of which one matches nothing. Both fail without the change. On a machine without zsh they check the bash half. Appending the line again at every start does no harm: setting the same option twice changes nothing.
