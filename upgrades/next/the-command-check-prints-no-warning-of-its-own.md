# The safety check before commands prints no warning of its own

## What Changed

The safety check before commands no longer prints a Python warning about its own text. It refuses the same commands as before.

## What to Tell Your User

You need to do nothing. The safety check that reads each command before your agent runs it no longer prints a warning about itself on newer versions of Python. What it refuses stays the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change the new case is planned to fail for both guards it reads, the one an update writes and the template: Python, told to treat warnings as errors, refuses the line. With the change both pass. The new case takes the longer Python programs out of both guards and lets Python compile each one with warnings as errors. It expects no error text and more than one program found. It does not run them, and it does not read the two short programs that stand directly on a command line of the guard.
