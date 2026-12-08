# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Local Verify can reuse a qualifying signed test result for a squash landing when GitHub links the landed commit to the exact tested change and the final tree matches. It now waits two minutes for a stable main head before scheduling an ordinary check.

## What to Tell Your User

When an eligible change lands exactly as tested, the Studio can move to the next change sooner. The Studio can reuse its own recent compatible full after a restart or same-holder lease acquisition. It runs a fresh full when main is unhealthy, evidence is missing, or the independent baseline comes due.

## Evidence

The affected fixtures exercise exact GitHub linkage, fail-closed fallback and the independent timing and lease limits.
