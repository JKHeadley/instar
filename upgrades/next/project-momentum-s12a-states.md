# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Project Momentum distinguishes work held by a confirmed wait, work it could not check, and activity that does not advance the project's milestones. Repeat-wake pacing uses progress tied to the exact restart attempt. Judgment and wakes use the session owner's local evidence, and uncertain enrollment or authority withholds an automated restart.

## What to Tell Your User

Project Momentum stays off by default. When enabled, it can show how recently a wait was checked and explain when it could not verify progress. The session's machine decides whether its own evidence supports a wake.

## Summary of New Capabilities

- Project Momentum reports wait coverage, verification freshness, and drift when enabled.
- Restart pacing credits verified progress to the attempt that owned the evidence. Wake delivery rechecks the current stall, lease, and owner pause.

## Evidence

The Studio passed TypeScript and 390 focused tests on source tree `d4f3ce0b`. Six unit cases were skipped. The suite covers attempt attribution, failed reads and retry baselines, the owner-local wake path, and pause or lease changes before injection.
