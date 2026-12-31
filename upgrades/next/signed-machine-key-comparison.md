# Compare machine identity keys through signed peer reads

## What Changed

Machine identity comparisons now use signed peer requests and record unread peers instead of treating a self-only read as healthy.

## What to Tell Your User

The identity check can now compare public key fingerprints with active peers and tells us which peers were not read.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The comparison had read only itself in the recorded rounds reviewed. The original run covered 130 selected files, including the five edited test files. The tests cover signed reads with re-announcement off, refusal, address checks, nonce and signature validation, no bearer fallback, revoked peers and a two-machine comparison.
