# Side-effects review for recovering the main credit baseline

**Date:** 2026-12-10
**Author:** Echo, Increasing Throughput

**Change class:** correction — corrects: observed #4560 remained uncredited after its verified parent completed — surface: Local Verify main scheduling

## Summary

A qualifying full local green that finishes after main moved can establish a baseline for the newer head only if the current squash child passes the existing signed exact-tree proof. If proof is unavailable or fails, the older parent does not refresh the current-main baseline and the full check remains eligible. Candidate refusals now write an audit event with a named reason. No new proof authority, durable schema, or configuration is added.

## Decision points

- A full local parent run counts only when it is green, complete across gating lanes, current for the machine, verifier, policy and node version, not borrowed, and has no flaky retry; the run must also complete under the current lease generation, epoch and holder. If main moved, it refreshes the baseline only after its exact child passes the proof below.
- A child still needs the existing signed import proof, exact parent and merge-tree equality, matching policy and runtime, unchanged squash audit inputs, and a protected current-main read.
- The independent baseline refresh for a moved main head is committed only together with that child's credit. If any proof check fails, the queued full main verification remains eligible and the current-main baseline stays due.
- A queued verification is removed only for the exact local main head that passed the proof. Other heads, remote work and pull requests remain eligible.

## Over-block

If main changes during the asynchronous proof reads, any evidence is unavailable, or the durable health write fails, the service declines credit and leaves the full check queued. It does not mark the older parent as a fresh baseline for the current head. A failed health write reserves neither the head nor a credit from the five-credit budget, so a later attempt cannot mistake an unfinished write for a completed credit. The audit event records the specific failed condition.

## Under-block

The service continues to rely on the existing signed proof and its accepted evidence fields. If that proof incorrectly certifies an incomplete or mismatched run, this change could also accept that incorrect proof; it does not introduce a new validation source. The current main head is read again before credit to detect movement during proof evaluation.

## External surfaces

No GitHub writes, user messages, merge authority, durable state format, or new configuration setting is added. The local audit log gains reason-specific decline events so operators can distinguish missing evidence, proof mismatch, lease changes and main movement.

## Rollback

Reverting the source restores the previous behavior, where a first full local parent check that finishes after main advances may not refresh the independent baseline. The child then remains queued for a full main check. No migration or state cleanup is required.

## Second-pass review

**Reviewer:** Scaling the Test Line — CONCUR on exact whole candidate tree c6d0d9bae9943c5a02143fe93abf627f2a365864. The source matches the reviewed fa1db1ad tree, including the before-commit guard, rollback on stale, per-head promise cleanup and commit-after-write credit accounting. The added test helper captures run input at spawn and avoids reading a temporary input file after cleanup. No remaining harm found.
