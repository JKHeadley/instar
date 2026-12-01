# Side-Effects Review — Create a Telegram conversation already bound to its project

**Version / slug:** `project-topic-creation`
**Date:** `2026-11-28`
**Author:** `echo (Jobs, Projects and One Source of Truth session)`
**Second-pass reviewer:** `fresh Claude reader (concurred) and fresh Codex GPT-family reader (concern raised on 596a4fea; addressed below, re-read on the new head)`

## Summary of the change

`POST /telegram/topics` accepts two optional fields, `projectId` and `projectVersion`. When both are present the route checks that the project is an active registry project, that this machine holds the shared write lease, and that the version is current, all before Telegram is called. After Telegram returns a new topic it re-checks the lease and writes `telegramTopicId` through the registry's existing version-checked `InitiativeTracker.update(..., { ifMatch })`. Success, and the first message, come only after that write. Every failure after the topic exists returns the exact `topicId`. A same-name existing conversation is never adopted. Callers that omit both fields are unchanged. Files: `src/server/routes.ts`, `src/core/InitiativeTracker.ts` (a failed JSON save now restores the prior in-memory record), `src/server/middleware.ts` (`/telegram/topics` gets the 120 s outbound-messaging request budget, and the request-timeout middleware sets `res.locals.requestTimedOut` when it answers with 408), `tests/integration/project-topic-creation.test.ts`, `src/data/awareness/project-topic-creation.md`, `docs/specs/project-topic-creation.md`. Tier 1: 4 files, about 120 added lines in the route and test; one review pass; first commit attempt.

## Decision-point inventory

- `InitiativeTracker.update()` JSON save failure — modify — restores the previous in-memory record and rethrows, instead of leaving an unsaved value visible.
- `POST /telegram/topics` project-link validation — add — refuses a malformed, inactive, stale-version or lease-less project link before any remote effect. Ordinary callers pass through untouched.

---

## 1. Over-block

A caller that previously sent a stray `projectVersion` or `projectId: null` alongside an ordinary request (both were ignored before) now gets 400. No current caller in the tree sends either field. An already-bound project whose topic was renamed gets 409 `project-topic-already-bound` with the exact topic id on a replay, rather than an idempotent 200; safe (no second chat), and the caller can verify via the registry.

## 2. Under-block

The lease checks do not fence the write. An asynchronous TaskFlow write can commit after the lease moves, and `ifMatch` compares against the process-local copy, so a new holder with a stale copy could accept an old version. Every existing registry write has this property, and `PATCH /initiatives/:id` has no lease check at all. Fencing by lease epoch belongs in the registry write layer and is tracked separately <!-- tracked: CMT-2393 -->. A replay of a project whose topic was renamed, or shares a name with another topic, returns 409 with the exact topic id rather than an idempotent 200: safe, not idempotent.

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

## 7b. Durability

Success needs the binding read back from the store (`project-topic-binding-not-saved` otherwise), and a JSON save failure no longer leaves the unsaved value in memory, so a retry cannot turn an undurable write into a successful replay.

## 7c. First-message delivery and request deadline

`messageSent` now reflects real delivery for every caller of the route: a quiet selectivity receipt reports `messageSent: false` with `firstMessageHeld: true` (before, any resolved send reported true, ordinary callers included). The route's request budget rises from the default to the 120 s outbound-messaging budget, and a project creation that finishes after a 408 records its topic id through the degradation reporter. The deadline is read from `res.locals.requestTimedOut`, which the middleware sets, because a late handler overwrites `res.statusCode` before its own send fails. The flag is new and read only by this route; other routes are unaffected.

## 8. Rollback cost

Revert the commit. Bindings already written are ordinary registry `telegramTopicId` values, identical to what `PATCH /initiatives/:id` writes, so no data repair is needed.

## Second-pass review

Reviewer: independent reader subagent. Concur with the review. Its one should-fix (a replay after a failed first message silently dropped the message) is applied: the replay now reports `firstMessageNotSent`, covered by a test.

Reviewer 2: fresh Codex (GPT family), read-only, exact head 596a4fea. Concern raised: (1) a lost TaskFlow race could report success without a saved binding; (2) the lease does not fence the write; (3) a fresh id already held by another project was not checked; (4) a failed JSON save left the binding in memory so a retry replayed it; should-fix: duplicate-name replay, fixture misses the TaskFlow path. Disposition: (1) fixed by read-back check and test; (3) fixed, check restored, with test; (4) fixed in InitiativeTracker.update with a test that fails without the fix; (2) shared by every registry write, documented and tracked as CMT-2393; duplicate-name replay is safe (409 with exact id) and documented; the TaskFlow return path is covered by a test that simulates a returned row without the binding. A re-read of the new head is required before merge.

Reviewer 2, re-read of 7ff597ea: concern raised — (a) a quiet receipt was reported as a sent first message; (b) a production request timeout could drop the topic id; should-fix: duplicate check skipped task records, awareness note could cause a duplicate resend, tests miss production persistence. Disposition: (a) fixed, with test; (b) route moved to the messaging budget and late completion recorded with the exact id; duplicate check now covers all records, with a task-record test; awareness note now says to check the topic history before resending; success test now sends a first message and asserts the binding was saved before the send. Production TaskFlow persistence remains covered by the read-back check and the simulated-row test, not by a live TaskFlow conflict.

## Class-Closure Declaration

- `unbounded-self-action` — closure: `n/a`. The only new notify is one degradation report per `POST /telegram/topics` request that finished after its 408. It is a one-shot, caller-driven report, not a self-triggered loop.

Reviewer 2, final re-read of 8d99d0b17f: concern raised — a late handler overwrote `res.statusCode`, so the post-408 report never fired and a created topic could be lost; should-fix: no read-back through the normal project endpoint. Disposition: the deadline is now an independent middleware flag; two tests mount the production `requestTimeout` middleware and cover a late success and a late refusal (both shown failing on the old check); the success test reads the binding back through `GET /projects/:id`.

Reviewer 2, re-read of ed95801d43: concern raised — an in-flight creation could bind a replacement record that reused the project id and version; should-fix: the spec claimed a separate production-listener check that the change does not run. Disposition: before binding, the route confirms the record is still the same active project (same `createdAt`) and otherwise returns `project-topic-project-replaced` with the exact topic id; a test covers it and fails without the check. The spec now states the verification the tests actually perform, including that no live TaskFlow revision conflict is run.

Reviewer 2, read of the staged tree before commit: concern raised — `createdAt` is millisecond-precise, so a same-millisecond replacement passed the identity check, and the test waited 5 ms so it passed without the check; should-fix: an archive during creation was reported as "replaced" without the current version. Disposition: identity is now the exact serialised record checked earlier (every write bumps the version), the test forces an identical `createdAt` and fails on a createdAt-only check, and an update to the same record returns `project-topic-version-changed` with `currentVersion`, with a test.

Reviewer 2, second read of the staged tree: concern raised — a byte-identical same-millisecond replacement still passes the identity check; should-fix: the post-timeout record depended on a degradation report the owner can silence; nit: a test count. Disposition: the topic id is now always written to the server log as well (tested); the count is corrected. The byte-identical case is not changed: a record identical in every field including its creation instant is indistinguishable from the original, so binding it yields exactly the requested state. A true per-record identity needs a registry data-model change and belongs with the registry write-layer work. Author and reviewer disagree on whether this case blocks; the PR states both positions.

Reviewer 2, exact-head read of c474b8faf1: CONCUR. Should-fix: the lost-write test returned a row already missing the binding, so it did not exercise the store read-back. Nit: after a timeout with an unsaved binding, the recovery text pointed at `GET /projects/:id`, which cannot show the topic. Disposition: a test now has `update()` claim the binding while the store lacks it (fails without the read-back check), and the recovery text names the exact topic when the binding was not saved.

Follow-up 29 Nov 2026 (Local Verify, topic-ref ratchet): the Laptop run of this PR failed `tests/unit/topic-ref-ratchet.test.ts`. Two message strings in the late-finish recovery path of `POST /telegram/topics` wrote `topic ${projectTopicId}` bare, which the ratchet counts as a new bare topic-id render. They now render the id through `topicRef(projectTopicId)`, which carries the topic's verified name or says it is unresolved. Wording change only: no new route, field, state or caller. Rollback: revert the two string edits. The recovery text and the degradation reason read the same except that the topic id is now followed by its verified name, or by a note that the name is unresolved.
