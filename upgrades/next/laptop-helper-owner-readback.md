# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The verification helper can take a fresh owner-capacity reading while it is idle. Request it with `GET /local-verify/helper-status?freshOwner=1`. The response uses the existing CPU, battery, memory pressure, and pause checks. Taking the reading leaves the sandbox stopped.

## What to Tell Your User

Before sending work to the Laptop, I can check how many test workers are available even after the helper restarts.

## Summary of New Capabilities

A read-only capacity check for an idle verification helper.
