# Recover a passing result after main becomes healthy

<!-- internal-only -->

## What Changed

Local Verify can re-offer a current-base pass after a health-only merge refusal. It verifies the base again and preserves the existing merge requirements.

## Evidence

The merge handoff fixtures cover both an unchanged and an advanced base after main recovers.
