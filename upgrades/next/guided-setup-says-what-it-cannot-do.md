# Guided setup says plainly that it cannot set up Grok Build or Pi yet

## What Changed

`instar setup` with Grok Build or Pi says that guided setup is not available for this program yet and stops at once. Before, it said that the program was not found, even when it was installed.

## What to Tell Your User

Guided setup does not work with Grok Build or Pi yet, and it now says so. Installing the program again would not have helped.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The wrong answer was found by reading the code of the command. How often somebody got it was not counted. Four cases cover each of the two programs, installed and not installed. Each checks the exact sentence, that the command ends with an error, that nothing else is printed, and that nothing is checked, installed or started before.
