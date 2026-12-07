# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The verifier can reuse a signed full test result when the commit that lands on main has the same tested tree and merge parents, with matching verifier, Node version, and policy. Queued checks reread main before starting so they can follow a newer landing.

## What to Tell Your User

When a verified change lands exactly as tested, the line can free a test machine for the next change. The Studio still runs its independent check when it comes due.

## Summary of New Capabilities

The verifier checks signed results against the landed tree and merge parents. It confirms the current main branch before starting a queued run locally or on a peer.

## Evidence

The candidate passed 510 targeted tests. The protected full verification and Mini agreement were still pending when this draft was prepared.
