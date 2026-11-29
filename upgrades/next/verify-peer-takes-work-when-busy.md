# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A Local Verify peer entry can carry `takesWorkWhenBusy: true`. The coordinator then still offers that one machine a full verification when the resource check reads it as busy or has no fresh load reading for it. Short memory, a machine below the size floor and a machine outside the pool still keep it out. While it reads busy it is offered pull requests only, never the check of `main`; a peer with measured headroom is always tried first; and each use writes a `peer-busy-allowed` line to the Local Verify log. Without the setting nothing changes.

## What to Tell Your User

A machine that is shared with other work can now be told to keep taking test runs even while it looks busy. It is a per-machine choice, off unless you ask for it, and I can turn it on or off for a named machine when you say so.

## Summary of New Capabilities

- Per-peer opt-in `takesWorkWhenBusy` on `monitoring.localVerify.peers` entries (exactly `true`; any other value is ignored).
- New audit event `peer-busy-allowed` with the overridden reason and the load reading.

## Evidence

On 29 November 2026 a 16-processor, 128 GB machine shared with other projects was added as a peer with enough shards to finish inside the lane limits, and was skipped twice in three minutes (`machine-busy` at load 64, then `load-unknown`), while processor use on it was about 600% of 1600%. Unit tests in `tests/unit/localVerify/peerVerifier.test.ts` cover the parser (exactly `true` only), the override for both reasons, the three reasons it never overrides, the ordering behind a peer with headroom, that it is never sent `main`, and unchanged behaviour without the setting.
