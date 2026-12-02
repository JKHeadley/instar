<!-- bump: patch -->

## What Changed

The always-loaded agent instructions use shorter lookup rows. Their full instructions remain available in Lookup details. The existing size and spare-capacity requirements stay in force.

## What to Tell Your User

The agent starts with a shorter lookup table and opens the full instructions when it needs them.

## Summary of New Capabilities

This is a maintenance fix for the existing instruction layout.

## Evidence

The existing headroom and reference layout tests cover the resulting core, reference pointers, and preserved details. The migration and lifecycle tests cover the generated instructions on refresh and initial setup.
