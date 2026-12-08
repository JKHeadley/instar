# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Local Verify can reuse a qualifying signed test result for a squash landing when GitHub links the landed commit to the exact tested change and the final tree matches. It now waits two minutes for a stable main head before scheduling an ordinary check.

## What to Tell Your User

When an eligible change lands exactly as tested, the Studio can move to the next change sooner. The Studio still runs a fresh full after a restart or lease change, when main is unhealthy or evidence is missing, and when the independent baseline comes due.

## Evidence

The affected fixtures exercise exact GitHub linkage, fail-closed fallback and the independent timing and lease limits.
