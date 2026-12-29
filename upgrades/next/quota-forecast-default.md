# Offer quota forecasts by default to agents with an account pool

## What Changed

Enable local quota history and the read-only forecast while preserving an explicit opt-out.

## What to Tell Your User

You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Token Pacing checks for an available forecast and records how many weeks of evidence it used on an ordinary installation. An ordinary agent with a pool could not show a forecast without a separate configuration change.
