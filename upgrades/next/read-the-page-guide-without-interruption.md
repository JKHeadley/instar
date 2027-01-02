# Your agent can read the built-in page guide without asking you

## What Changed

Looking up the built-in page instructions needs no grant. Other tools keep their current rules.

## What to Tell Your User

Your agent can check how to write a page without interrupting you. You can leave your settings alone.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, the server misses the guide when checking for a read that needs no grant. The list used to generate the hook also lacks the expected guide entry. The tests compare the generated hook with the server. With no prior permission, the admission checks still ask for publishing, deleting, copying, a combined guide and publish action, and a guide on a different service.
