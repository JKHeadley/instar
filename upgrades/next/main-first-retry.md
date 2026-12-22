# Reusing a passing check after a restart

<!-- bump: patch -->

## What Changed

After a restart, a full local check of the current main branch can count as a baseline when a test passes on retry and the verifier has no record of that file needing another retry in the past day.

## What to Tell Your User

A passing check can save you a second run after a restart. The verifier still blocks reuse if it finds a repeated retry or cannot read the saved history file.

## Summary of New Capabilities

The verifier records the retry and keeps the older history marked incomplete. Each later change still needs its own evidence.

## Evidence

The local verification service tests cover a first retry after restart, a recorded repeat, an unreadable file and a change of lease holder or epoch.
