<!-- bump: patch -->
## What Changed

The unused files `SendGateway` and `ConvergenceChecker` are removed. No part of the program ever called them. The component page no longer says that every outgoing message passes through `SendGateway`. The checks that do run (`CoherenceGate`, the tone gate and `convergence-check.sh`) are unchanged.

## What to Tell Your User

Nothing changes in how I check my messages. I only removed an old check that was described on a page but never ran.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A search of the whole history of main found no program file that imports `SendGateway`; `ConvergenceChecker` was imported by `SendGateway` alone. Credentials in outgoing messages are looked for by `PolicyEnforcementLayer`, which `CoherenceGate` uses and the server starts.
