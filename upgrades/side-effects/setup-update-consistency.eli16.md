# Setup and update consistency

An updated installation should work the same way as a new one. This change keeps existing settings and checks that an interrupted update can be completed without losing local edits. If a customized copy needs review, keep it in place and review it before resuming that operation.

The same helper now guides both a new setup and a routine update. A scheduled job can use a short result from its own check to choose how much work to do. Other jobs keep their own choices. If two callers need the same device, the second waits its turn. If the helper cannot confirm that it has the turn, it stops before sending input.

A restart alone does not show that an interrupted update finished. Before putting an installation back into use, the team needs to compare the installed files and settings with the expected versions and check that the affected actions work. The recovery check happens on an isolated copy so that a practice run cannot send real input or make changes elsewhere. If that check fails, the installation stays out of service until the team can verify a repair or restore a compatible copy.
