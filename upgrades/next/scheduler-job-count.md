# The scheduler health check counts jobs from both locations

## What Changed

The health check now counts jobs defined in separate schedule files alongside the older job list. When the same job appears in both places, the schedule file wins, just as it does when the scheduler starts. The check also reports an unreadable jobs.json file instead of silently passing.

## What to Tell Your User

The health page no longer suggests a restart just because some jobs are saved in separate files.

## Summary of New Capabilities

This fixes an existing check. Jobs run as before.

## Evidence

On December 24 one server had 208 loaded jobs, including 93 absent from the old list. The check counted only 115 and suggested restarting. The regression case covers a shared definition and a missing job.
