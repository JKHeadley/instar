# Side-Effects Review — Create a Telegram conversation already bound to its project

**Version / slug:** `project-topic-creation`
**Date:** `2026-11-28`
**Author:** `echo (Jobs, Projects and One Source of Truth session)`
**Second-pass reviewer:** `independent reader subagent (correctness review of route, spec, test); concurred, no blockers`

## Summary of the change

`POST /telegram/topics` accepts two optional fields, `projectId` and `projectVersion`. When both are present the route checks that the project is an active registry project, that this machine holds the shared write lease, and that the version is current, all before Telegram is called. After Telegram returns a new topic it re-checks the lease and writes `telegramTopicId` through the registry's existing version-checked `InitiativeTracker.update(..., { ifMatch })`. Success, and the first message, come only after that write. Every failure after the topic exists returns the exact `topicId`. A same-name existing conversation is never adopted. Callers that omit both fields are unchanged. Files: `src/server/routes.ts`, `tests/integration/project-topic-creation.test.ts`, `src/data/awareness/project-topic-creation.md`, `docs/specs/project-topic-creation.md`. Tier 1: 4 files, about 120 added lines in the route and test; one review pass; first commit attempt.

## Decision-point inventory

- `POST /telegram/topics` project-link validation — add — refuses a malformed, inactive, stale-version or lease-less project link before any remote effect. Ordinary callers pass through untouched.

---

## 1. Over-block

A caller that previously sent a stray `projectVersion` or `projectId: null` alongside an ordinary request (both were ignored before) now gets 400. No current caller in the tree sends either field. An already-bound project whose topic was renamed gets 409 `project-topic-already-bound` with the exact topic id on a replay, rather than an idempotent 200; safe (no second chat), and the caller can verify via the registry.

## 2. Under-block

The in-process guard serialises same-project creates on one machine only; across machines the two lease checks plus the version check carry the guarantee. A small window remains between the second lease check and the registry write. `PATCH /initiatives/:id` has no lease gate, so a standby machine could still write the same record independently; the version check catches that within a store. These are pre-existing properties of the registry, not introduced here.

## 3. Level-of-abstraction fit

Binding lives on the existing creation route and reuses the registry's own compare-and-swap. No new store, no parallel registry path, and no Chief of Staff tracking binding.

## 4. Signal vs authority compliance

The new checks are input validation and registry-consistency refusals, not judgment calls. They hold no authority over messaging content or agent behaviour; they only refuse to write a binding that would be stale or unauthorised. Compliant.

## 4b. Judgment-point check

No competing-signals decision point. Name similarity is deliberately not used to infer project membership.

## 5. Interactions

Shares the route with issue topics (refused when project fields are present) and ordinary topics (untouched; existing 10 issue-route tests and the people-roles route tests pass). Writes only `telegramTopicId`; the owner-tree grouping in PR 3921 reads that field, so a project chat created this way groups correctly once 3921 deploys.

## 6. External surfaces

New optional request fields and new typed error codes on one authenticated route: `project-topic-requires-id-and-version`, `project-topic-registry-unavailable`, `project-topic-creation-in-progress`, `project-topic-project-not-active`, `project-topic-already-bound`, `project-topic-version-changed`, `project-topic-existing-conversation`, `project-topic-binding-pending`, `project-topic-follow-up-failed`, plus `firstMessageNotSent` on a replay. The phone allowlist does not include this route.

## 7. Multi-machine posture (Cross-Machine Coherence)

Lease-gated write to the shared registry: the creating machine must hold the shared write lease both before Telegram is called and before the bind, so a standby cannot bind. The binding then replicates through the registry's normal path. **Status surfaces:** none changed.

## 8. Rollback cost

Revert the commit. Bindings already written are ordinary registry `telegramTopicId` values, identical to what `PATCH /initiatives/:id` writes, so no data repair is needed.

## Second-pass review

Reviewer: independent reader subagent. Concur with the review. Its one should-fix (a replay after a failed first message silently dropped the message) is applied: the replay now reports `firstMessageNotSent`, covered by a test.
