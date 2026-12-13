# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A Local Verify peer entry can now carry an optional `maxLoadPerCore` in (0, 1]. The coordinator offers that peer a new verify only while its fresh per-core load is strictly below the value. No reading, or an invalid value, holds new offers to that one peer; an invalid value is also reported once as a degradation. Runs the peer already accepted are unaffected. Entries without the field keep their offers, with one exception that applies to every peer: if a peer's entry is removed or its address changes while an offer is being reserved, that run is not offered to it, and the next dispatch uses the new entry.

## What to Tell Your User

I can now give one test machine its own, lower load limit, so it only takes new test runs while it is quiet enough. Other machines keep working as before. The one change for every machine: if its settings change at the moment a run is being handed to it, it waits for the next hand-off instead.

## Summary of New Capabilities

- Per-peer strict load ceiling for new Local Verify offers (`monitoring.localVerify.peers[].maxLoadPerCore`), read live at the moment of reserving.
- New journal event `peer-skipped-ceiling` with the peer, reading, ceiling and reason (`over-ceiling`, `load-unknown`, `load-unreadable`, `ceiling-invalid`), rate-limited per peer and reason.
