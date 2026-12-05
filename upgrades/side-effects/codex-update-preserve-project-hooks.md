# Side-Effects Review — Preserve Codex project hooks on update

**Version / slug:** codex-update-preserve-project-hooks
**Date:** 2026-12-01
**Author:** Echo Engine

Change class: correction — corrects: updater discards custom commands in mixed Codex hook groups — surface: Codex project hooks during update

## Summary of the change

PostUpdateMigrator stops writing or arming the project registration while still refreshing built-in scripts. The lifecycle fixture seeds the project registration before migration and checks the installed guard and exact registration bytes.

## Decision-point inventory

- Codex project registration during update — remove — eliminate the group rewrite and trust driver while retaining the framework-specific skip record.
- Built-in script refresh — pass-through — still runs on update.

## 1. Over-block

A Codex project with a missing registration keeps that state during update. A fresh setup still registers hooks. An existing registered but untrusted or disabled hook also retains that state. An owner-reviewed registration or trust repair is separate from migration.

## 2. Under-block

An older running updater or a recovery path that invokes setup can still reach the old writer. Studio boot clearance requires a separate rehearsal of both paths with the exact package.

## 3. Level-of-abstraction fit

The migration is responsible for preserving operator-owned registrations while updating the scripts it owns.

## 4. Signal vs authority compliance

No new block/allow surface or trust authority. [Signal vs authority](../../docs/signal-vs-authority.md)

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point.

## 5. Interactions

Removing both the writer and the trust driver prevents an update from trying to re-arm registrations it did not change. The update still replaces the managed scripts. The disposable upgrade rehearsal covers old-version fallback and first-boot recovery.

## 6. External surfaces

The changed output is a skipped registration action in migration reporting. No operator-facing actions are added.

## 7. Multi-machine posture

Hook registrations and trust remain machine-local. Every machine running the corrected migrator preserves its own registrations. Studio boot depends on its exact version-to-version test. No status, health, or capabilities endpoint changes.

## 8. Rollback cost

If preservation fails on the intended live route, withhold Studio activation. A destructive fallback negative control disqualifies automatic update. An attended route requires independent proof that the older writer and setup/reinstall recovery are fenced. Save the registration bytes or record its absence before any admitted live transition. On a live mismatch, keep starts paused and restore and verify the prior state. If a production regression is found, hold subsequent updates and ship a higher version with the reviewed correction. Reinstalling the earlier writer can reintroduce the original defect.

## Conclusion

The candidate removes registration mutation from the reviewed migration path. The installed Studio transition requires separate evidence.

## Second-pass review

Identity concurred on the exact source and fixture tree 5c22a7b64a437a4c2afa61ef044bc4965299b081. Final packaging review is pending.

## Evidence pointers

Node 22 compiler, three migration unit cases and two lifecycle cases passed. Exact upgrade and first-boot rehearsal remain pending.

## Class-Closure Declaration

Class: destructive replacement of mixed Codex project hook groups during PostUpdateMigrator. The correction removes the writer from that path. Setup and older-updater paths remain outside the correction and are covered separately by the rollout rehearsal.
