# Side-Effects Review — A stranded green survives a server restart

**Version / slug:** `stranded-green-survives-restart`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** echo-increasing-throughput (peer session, non-author)
**Change class:** `Change class: correction — corrects: a green verification stranded by a status-* handoff answer is lost when the server restarts before main is green — surface: the green is restored at boot and re-offered once main is green`

Tier 1, reversible code change. No spec-convergence round; effort so far is one isolated build pass. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`LocalVerifyService` keeps the set of stranded green keys (pull request and head) in `state/local-verify/stranded-greens.json`, rewritten whenever that set changes. At boot, after the index is rebuilt and only on a non-peer server, each entry is restored when the index still holds that pull request's newest record for the same head with a success outcome; anything else is dropped and the file is rewritten. One audit event, `merge-handoff-stranded-restored`, records how many were restored and dropped. The existing main-green loop and `reofferStranded` then work as before.

## Decision-point inventory

- `LocalVerifyService.boot` — modify — restore stranded greens from the state file after `rebuildIndex`.
- `LocalVerifyService.offerMerge` and the main-green loop — modify — persist the stranded key set after each change.

## 1. Over-block

Nothing is blocked. A restored entry only puts a green back on the existing re-offer list; the merge watcher still decides.

## 2. Under-block

A write failure is audited and leaves the in-memory behavior unchanged, so only a restart after a failed write loses the re-offer, as it did before this change. The one-time transient context-read retry stays in memory, as its own review states.

## 3. Level-of-abstraction fit

The verifier already owns the stranded list and its re-offer; the file is that same list on disk, next to the merge-hold marker the service already writes.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

The file holds pull request numbers and heads only. A restored entry re-enters `offerMerge`, which re-checks the base (a moved base requests a fresh verification) and hands off to the unchanged watcher with all of its gates.

## 4b. Judgment-point check

The restore test is structural: same pull request, same head, success outcome, no newer record. It does not judge merge eligibility.

## 5. Interactions

- A restored record is the index object, so the superseded check in `reofferStranded` behaves exactly as for an in-memory strand.
- A stale base on re-offer goes through the existing fresh-verify path; this change does not touch it.
- Peer-only servers skip the restore, like the other boot restores.

## 6. External surfaces

One new state file (mode 0600) holding pull request numbers and head shas, and two audit events (`merge-handoff-stranded-restored`, `stranded-greens-write-failed`). No network calls, notices, endpoints or credentials.

## 7. Multi-machine posture

Machine-local by design: the file lives in the state directory of the verifier that owns the merge handoff, the same place as its merge-hold marker. It is not replicated.

## 8. Rollback cost

Revert the code and documentation and ship the normal patch update. The leftover file is ignored by the old code; no migration or state repair is needed.

## Conclusion

The change makes the existing stranded-green re-offer survive a restart, with no new merge path and no change to merge gates. It is ready for independent review and the coordinator's focused screen; tests have been written but not run by this author.

## Evidence pointers

- Pull request 4542: stranded 12:48, Studio restart 13:05, main green 13:51 on 10 Dec 2026, no re-offer.
- Focused tests added in `tests/unit/localVerify/strandedGreenReoffer.test.ts`; not run by author per coordinator direction.

## Screen

Mini screen run-486 (all of tests/unit/localVerify plus the push-hook rule files, tsc, lint), queued by Turns (60d6682b) on source tree 40838fd6; the review trace and this note's review section are the only changes since, and need no re-screen.

## Screen

Screen run-486 GREEN on the pre-G-V tree; this tree is the same change merged cleanly (git merge-tree, no conflicts) onto main 3b365297 after G-V #4554; a fresh screen by Turns on this exact tree (whole tests/unit/localVerify folder, tsc, lint).

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message b18b2ee8-6ba3-4314-aecd-e96534a068a1, harm-only, one round: "The new guard skips null, primitives, and rows with wrong field types before dereferencing; a damaged valid JSON file no longer takes down boot, and malformed rows are included in the dropped count. Valid rows still restore only when they match a successful indexed record with no newer record; re-offer uses the existing path and base check. No remaining named harm found."
