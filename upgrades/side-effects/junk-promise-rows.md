# Side-Effects Review — stop junk promise and order rows at the source

**Version / slug:** `junk-promise-rows`
**Date:** `2026-12-10`
**Author:** `Gap Fixes Go Live (echo)`; patches drafted 2026-12-08 by the commitments-memory session
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction

## Summary of the change

Four generator fixes from the 8 Dec triage of 968 open promise rows (Chief 2878f73f, CMT-3720). The patches and one earlier review round (REVIEW.md: 1 LAND, 3, 4 and 5 LAND WITH FIX, fixes folded in) live in the commitments-memory handoff folder. Rebased onto main fe3bf898; the order-capture hunk in routes.ts was re-placed by hand after #4461 moved it, with the same content.

1. Order capture (`src/orders/orderModel.ts`, `src/server/routes.ts`): a captured order's retry id is `captureRetryId(subject, sentence, dueAt)`, so copies of one message to N sessions dedupe to one order through the existing same-id dedupe in OrderStore.create. Capture skips an assignee equal to `followThrough.chiefOfStaffConversation`; that setting is left unset here on purpose (setting it also turns on Chief copies of overdue orders), so the skip is inert until someone sets it.
2. Merged pull request closes its promise (`src/monitoring/CommitmentTracker.ts`, `src/server/routes.ts`, `src/commands/server.ts`, `src/scaffold/templates.ts`): new verificationMethod `pr-merged` with verificationPath `owner/repo#N`. A 10-minute sweep reads `gh pr view --json state,mergedAt` and delivers only on MERGED with mergedAt, own-origin rows only.
3. Failure-callout investigator prompt (`src/scaffold/templates/jobs/instar/failure-callout-investigator.md`): read `GET /commitments?status=active` and reuse an open promise covering the same class fix before opening a new one.
4. Memory export (`src/memory/MemoryExporter.ts`): skip `session:`-sourced entities unless `includeSessionDigests`; an all-filtered export overwrites only a file carrying the generator's own marker.

Harm removed: real promises drowned in copies and finished work (413 copy rows, 32 done-by-merge rows, split repair ids), so 23 passed a hard deadline unseen.

## Decision-point inventory

- Order capture: whether a message records an order (new: Chief-of-Staff skip, inert while unset) and which id it gets (dedupe).
- Promise close: a new automatic deliver path, only on a verified MERGED state.
- Memory export overwrite guard: narrowed to generator-marked files.

## 1. Over-block

Two genuinely different orders with the same subject, sentence and due minute from one sender would merge into one. That is the same instruction by any reading. No other legitimate input is refused.

## 2. Under-block

Existing duplicate rows are not closed (triage does that). Promises that never set `pr-merged` are not closed by merges. The investigator's reuse depends on model judgment and can still miss a match.

## 3. Level of abstraction

Each fix sits at the generator that produced the junk: the capture id, the tracker sweep, the job prompt, the exporter filter. No new subsystem.

## 4. Signal vs authority

The pr-merged close acts only on GitHub's authoritative MERGED state and fails closed on every error. The capture id change is a dedupe key, not a gate. No brittle check gains blocking authority.

## 5. Interactions

The pr-merged sweep runs beside the existing sync sweep, which skips these rows (tested). Own-origin filter prevents a replicated row from delivering a local row with the same id. The exporter change affects only the generated MEMORY.md render; SemanticMemory is untouched.

## 6. External surfaces

One `gh` read per opted-in promise every 10 minutes (zero such rows today; well under GitHub limits). No message to any person is added or changed. Agents learn the new method through one CLAUDE.md template line.

## 7. Multi-machine posture

Promises and orders are per-machine stores already; the pr-merged sweep is machine-local by design and only touches rows whose origin is this machine, so two machines never close one row. The job prompt and exporter are per-agent files refreshed on update (built-in job markdown is overwritten by InstallBuiltinJobs on every update, so installed copies get the new prompt).

## 8. Rollback cost

Revert the commit and ship a patch. No data migration and nothing deleted. One known effect: after a rollback, the old verification sweep reads any row created with pr-merged as an unknown method and marks it violated (CommitmentTracker verifyOneTimeAction default branch on main). The row stays stored, and no alert fires because it was never verified, but its status would need a manual reset. Zero such rows exist today.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Gap Fixes Go Live, briefed without secrets, read-only (CONCUR on all four at worktree base fe3bf898 with this diff, 21:17 PT Thu 10 Dec 2026). No named harm. Notes, none holding: (a) when one message gives the same task to several sessions, only the first recipient now owes an order; (b) the first pr-merged check runs 10 minutes after start; (c) the memory-export route still says "existing file preserved" when an all-filtered generated file was rewritten (text to the calling agent only). Compile names, imports and signatures checked by reading; nothing was run.

Tests a screen should run: tests/unit/orders-*.test.ts, tests/integration/orders-routes.test.ts, tests/unit/CommitmentTracker*.test.ts, tests/unit/scaffold-templates.test.ts, tests/unit/claude-md-*.test.ts, tests/integration/commitments-*.test.ts, tests/unit/failure-callout-job.test.ts, tests/e2e/failure-callout-process-lifecycle.test.ts, tests/unit/job-template-auth-lint.test.ts, tests/unit/memory-exporter.test.ts, tests/unit/MemoryExporter-session-digests.test.ts, tests/integration/memory-exporter.test.ts, tests/e2e/memory-exporter-lifecycle.test.ts.
