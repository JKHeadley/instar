# Side-Effects Review — the held copy names every folder it keeps, and why

**Version / slug:** `held-in-service-copy-followup`
**Date:** `2026-12-14`
**Author:** `echo (Version Compatibility)`
**Second-pass reviewer:** `Scaling the Test Line (non-author static read)`
**Change class:** correction — corrects: observed: in the held-copy reviews of 14 Dec 2026, a stat error other than not-found read as "missing", and a kept folder could go unnamed in the pass result — surface: the GET /updates/held-copy result names every folder the pass keeps and why

## Summary of the change

This is a Tier 1 change of four small edits to `src/core/HeldInServiceCopy.ts`, plus tests in `tests/unit/held-in-service-copy.test.ts`. It touches 2 files and about 70 lines, most of them tests. It follows the held-copy change merged as #4714, and comes from two non-author review notes on that change (Scaling: the line-727 comment overstated; Identity: a kept folder could go unnamed).

1. In the ownership test, only a not-found error from `lstat` reads as `missing`. Any other stat error is now the reason `stat-failed`. Before this, an interrupted retirement whose folder could not be stat-ed for another reason was treated as already removed: the folder was kept but not named. Now it is kept and named with `:stat-failed`.
2. When retirement keeps an older copy for a reason that is not a deferral, the pass result now also carries `retire-preserved:<reason>`. Before, only the folder name was listed. This covers both the check before the move and the second check after it.
3. An unrecorded staging folder that cannot be read is now kept and named. Before, it was kept but left out of the preserved list.
4. The three `@silent-fallback-ok` comments now say what the code does.

Effort: one review round (Scaling's read found one assertion that could not reach the code path, and asked for a scoped stub in place of a chmod; both were applied).

## Decision-point inventory

- Ownership test (`ownedSync`): **modify**. Only the reason string for non-ENOENT stat errors changes. Every non-null reason already kept the folder.
- No new decision point. Nothing is removed that was kept before.

## 1. Over-block

No issue identified. A stat error that is not not-found already prevented removal. The only behaviour change: in the interrupted-retirement path, such a folder is now named in the result rather than silently treated as gone. The record entry is dropped exactly as before.

## 2. Under-block

No new gap. The not-found distinction is scoped to the ownership test (`ownedSync`). Reconcile's ordinary check of recorded copies still uses `bigStat`, which reads any stat error as absent and drops that record entry without removing the folder; that path is unchanged. Reconcile's identity check before retirement still lists only the folder name, without a reason.

## 3. Level-of-abstraction fit

Right layer: the pass result is the only place these reasons surface, and it is read by `GET /updates/held-copy`.

## 4. Signal vs authority compliance

Compliant. The change only adds reporting. It holds no new blocking authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

No interactions change. The `preserved` list grows by at most one reason string per kept folder.

## 6. External surfaces

`GET /updates/held-copy` shows the extra `retire-preserved:<reason>` and `:stat-failed` strings in the last pass result. No consumer parses these strings.

## 6b. Operator-surface quality

Not applicable: no dashboard file is touched.

## 6c. Delight the user

Not applicable: no screen a person sees is touched.

## 7. Multi-machine posture

Machine-local by design, as before: each machine holds and reports on its own copy.

## 8. Rollback cost

A revert. No state format changes; the record file is untouched.

## Class-Closure Declaration

`unbounded-self-action`: closure `guard`, enforcement `ratchet`, citation `tests/unit/self-action-convergence.test.ts`. This change touches the registered controller `held-in-service-copy-attempt`, but only its reporting. The attempt budget and its registry entry are unchanged, and the ratchet still covers them.

## Seen before

- **Searched:** the #4714 side-effects record and the held-copy open-items log.
- **Found:** on 14 Dec 2026 both notes were logged there: Scaling's line-727 wording note, and Identity's note that the unreadable-staging case kept the folder without naming it.
- **Differs:** this change makes both fixes, adds the stat-failed reason, and names retire reasons.

## Second-pass review

**Reviewer:** Scaling the Test Line, a non-author static read on 14 Dec 2026. Round 1 held one test assertion that reconcile reached before retirement, and asked for a scoped read-error stub in place of chmod 000. Both were applied in r1. Scaling then concurred on the frozen r1 patch: the replacement now happens after reconciliation, the package and marker cases reach the intended checks, both scoped stubs are restored in finally blocks, and the reporting adds no removal authority. Scaling also asked that the record keep the stat distinction scoped to ownedSync, which section 2 now does.
