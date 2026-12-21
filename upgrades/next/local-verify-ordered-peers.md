# Checking Changes on Two Machines in Order

<!-- bump: patch -->

## What Changed

A private experiment lets a second machine check a change farther down the queue while the faster machine keeps working through the changes ahead of it.

## What to Tell Your User

No action is needed. The experiment has no live activation. Its tests check that the second result only counts when the exact changes ahead have landed and the proposed files still match.

## Summary of New Capabilities

The coordinator records who owns each check and connects a failed prediction with one independent repeat. It keeps the original evidence after a restart.

## Evidence

See the ordered verification design and the unit, integration and lifecycle cases for two peers. The timing estimates are models.
