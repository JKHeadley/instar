# Side-Effects Review — A Head That Failed on Its Own Change Is Not Run Again, on Any Machine

**Version / slug:** change-caused-failure-marks
**Date:** 2026-12-21
**Author:** Echo, Small Failures (on the Chief of Staff's ruling and Ladder Operations' build review, 20 Dec)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: dark: monitoring.localVerify.changeCausedMarks

## Summary of the change

Spec: docs/specs/local-verify-change-caused-failure-mark.md (converged and approved).

- src/localVerify/changeCausedMarks.ts (new): the fixed mark comment (one plain sentence and one hidden line holding repo, PR, exact head and a 16-hex hash of the local failure reference), its strict parser, `readMark` (any valid matching comment by the trusted account marks the key; absence needs a complete listing in which every matching comment has a readable author), a per-machine in-memory cache with fencing (a failed read changes nothing known; an older read never overwrites a newer read or local write, or crosses a lease change), and the GitHub seams (complete paged listing, live PR with opener id, the account's own id, one post that tells a clear refusal from an answer that may have landed).
- src/localVerify/LocalVerifyService.ts: the switch `monitoring.localVerify.changeCausedMarks` (absent ⇒ off); one exact-key guard read at restore (a marked saved entry is not restored; reserved or adopted work is never dropped), admission (every request path, before any queue change; answers `change-caused-failure`, 409), operator front and release (the hold is left as it was), local selection and start, and peer selection with its pre-hand-off recheck. A queued PR entry counts as read only when a read begun in the current lease epoch has finished; local and peer selection hold it and start its read (at most 4 at a time), and a read that crossed a lease change is read again. On becoming lease holder every queued key is read, whatever its age; main is not held. A marked queued entry leaves the queue and its capacity count. `writeFailureMark`: lease holder only, CHANGE-TRIGGERED only, backed by a retained failed full run of this exact key in this machine's journal, only on a PR the agent's own publisher opened, only as the configured `expectedGhLogin` (read fresh; the post pins one GitHub environment for its identity read and the POST, and the lease, switch, stopping and pending-record checks run after its last await; the posted comment's author must match); serialised per key; an existing mark is success; the key is recorded on disk before its post and a post without a clear answer is never posted again by this machine: only a read that finds it clears it; a pending record that exists but cannot be read or is damaged refuses every write and is left as it is.
- src/localVerify/localVerifyRoutes.ts: `POST /local-verify/failure-marks` behind the bearer and lease gate, strict body, refusal codes mapped to HTTP statuses; `change-caused-failure` maps to 409 on the request and queue-control routes.
- src/localVerify/serviceSeams.ts: builds the seams over the agent's own GitHub identity and its configured login, keeping the HTTP status.
- src/localVerify/localVerifyWiring.ts: reads the switch live.
- src/localVerify/waitingList.ts: the waiter removal reason `change-caused-failure`.
- src/data/feature-ladders.json: the ladder entry (disposition ladder, final default-on, risk sensitive). src/data/awareness/local-verify-failure-marks.md: the agent's note.
- Tests: tests/unit/localVerify/changeCausedMarks.test.ts, tests/integration/local-verify-failure-marks-route.test.ts, tests/e2e/local-verify-failure-marks-alive.test.ts.

**Checked outside the suite:** a strict TypeScript check of the new module with resolution is clean; a strict single-file check of each changed source file adds nothing over main except the diagnostics this check gives for imports it does not resolve. Every unit-test row was replayed against the transpiled module and passed.

## Decision-point inventory

The spec's `## Decision points touched` table: the exact-key guard and the write conditions (invariant), an unknown key admitted (judgment-candidate with a floor), comments only on the agent's own publisher's changes (invariant, the Chief of Staff's ruling), only the trusted account's comments count (invariant), no clear (invariant), and the takeover pass's two limits (judgment-candidates).

## 1. Over-block

A wrong mark blocks one exact head until new code is pushed. Marks are written only from a CHANGE-TRIGGERED attribution backed by a recorded failure, so line and verifier failures are never marked.

## 2. Under-block

An unreadable listing leaves a key unknown and admitted, exactly as today; one degradation report is raised per outage, and the held-on-arrival check stays in force until install on every machine. A mark posted by an earlier holder after this machine's takeover read is the disclosed one-call race.

## 3. Level-of-abstraction fit

One guard on the exact key, read from a cache, at the points where work enters or starts. GitHub is never read on the hot path.

## 4. Signal vs authority compliance

Only comments by the agent's own account count, by stable numeric id; any other text is ignored. A mark can only block; nothing lifts one except new code.

## 5. Interactions

Admission gains one GitHub read per request while the switch is on. The recorded-failure rerun meets the guard too: a marked head is not rerun. Status reconciliation and the merge floor ignore mark comments.

## 6. External surfaces

One comment per marked (PR, head) on the agent's own publisher's pull requests. It names nobody and has no at-sign. Nothing is posted while the switch is off, and nothing on any other author's change.

## 7. Multi-machine posture (Cross-Machine Coherence)

Marks: unified (they live on GitHub; every lease holder reads them). The cache: machine-local by design, a refreshable copy of the GitHub truth.

## 8. Rollback cost

Switch it off (nothing is read or written; existing comments become inert), or revert the commit.

## Seen before

- **Searched:** the Small Failures attribution receipts and the verify logs for 19-20 Dec
- **Found:** #4834 and #4849 each ran a full run again after the 20 Dec verifier install and failed on their recorded cause
- **Differs:** the failure is kept across verifier changes and machines, not only in one machine's index

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.
