## What Changed

Machine restart approval goes to the configured Chief of Staff topic. Installations without that topic continue to use the lifeline topic.

## What to Tell Your User

Look in the Chief of Staff topic for the machine's restart approval when that topic is configured. The existing buttons still let you opt in or decline from your phone.

## Summary of New Capabilities

The existing restart approval can reach the Chief of Staff topic.

## Evidence

The machine maintenance route test checks the destination and both buttons through the Telegram adapter. The lifecycle test checks production topic selection. The controller tests cover owner-only approval and readiness checks.
