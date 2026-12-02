<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The always-loaded agent instructions use shorter lookup rows. Their full instructions remain available in Lookup details. The existing size and spare-capacity requirements stay in force.

## Evidence

The existing headroom and reference layout tests cover the resulting core, reference pointers, and preserved details. The migration and lifecycle tests cover the generated instructions on refresh and initial setup.
