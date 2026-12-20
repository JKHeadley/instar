# Secret Scanning After a Force Push

**Version / slug:** group-secret-scan-force-push

**Date:** 2026-12-19

**Change class:** correction — corrects: observed: a missing previous main commit prevents the history scan from completing — surface: secret scan results after a force push

## Scope

This group contains one change. Its [individual review](secret-scan-force-push.md) describes the implementation and operational limits.

## Decision points

When the previous main commit is unavailable or divergent, the scanner reads the history reachable from the new commit and checks relevant files in that tree. A failed listing blocks the scan. Only a confirmed finding triggers rotation guidance.

## Review and tests

Ladder Operations reviewed the protected workflow on 55c1e510. The focused run passed all 462 tests. Both tree and range listings returned all 124 expected paths in the real repository.

## Rollback

Reverting the workflow and its helper together restores the earlier range handling and its failure on unavailable base commits.

## Seen before

- **Searched:** I checked the history of the Secret Scan workflow and its allowlist checker for force pushes, missing base commits and scan ranges. I also read the earlier review for #3619.
- **Found:** On 2026-11-21, #3619 (d030c0a2d7) introduced the scan and documented that it fails when a force push leaves the previous commit unavailable.
- **Differs:** When a main push has no usable ancestor, the workflow scans the history reachable from the new commit and checks the relevant files in its current tree. A scanner error still blocks the check. Only a reported finding triggers credential rotation advice.

## Class-Closure Declaration

The workflow runs only in response to repository events. It neither schedules another run nor modifies branches.

## Second-pass review

**Reviewer:** Ladder Operations

Ladder Operations independently reviewed the protected workflow and the script that lists files for scanning and concurred.
