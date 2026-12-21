# Checking Two Waiting Changes Together

<!-- bump: patch -->

## What Changed

An authorized coordinator can use two slots on one worker to check two changes together. It records each opening before sending the second job. The second result counts only after the first change lands and the proposed files match the tested files exactly.

## What to Tell Your User

If the prediction changes, the second change gets its own check. A failed ordinary check still counts. Existing installations continue with their current settings.

## Summary of New Capabilities

A separately approved measurement can use up to three openings. Repairs take priority. The coordinator keeps the original signed answers, stops further openings on an unsafe or slow result, and records the reason when a result remains uncertain.

## Evidence

The design includes checks for a restart, a missing answer, a repair arriving during prediction and a changed landing. The experiment has no measured speedup yet.
