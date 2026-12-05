# Feedback status stays responsive

<!-- bump: patch -->

## What Changed

Feedback status replies immediately while the server measures the size of cached dependencies in the background. The status response identifies whether the size is current or still being measured.

## What to Tell Your User

Feedback status can now load without waiting for the server to count every cached file.

## Summary of New Capabilities

The feedback status endpoint reports the age and availability of its cached size estimate as a measurement state.

## Evidence

The feedback executor tests cover a delayed scan alongside an unrelated health request, cache changes, and limits on the measurement.
