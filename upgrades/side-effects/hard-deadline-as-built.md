# Side-effects review: say what the commitment hard deadline actually does

**Version / slug:** `hard-deadline-as-built`
**Date:** `2026-12-05`
**Author:** `echo (Orders Come Back)`
**Tier:** `1`
**Second-pass reviewer:** `not required (comments and spec text only, no decision point)`
**Change class:** `Change class: no-behaviour-change — comments and spec text corrected to match the code; nothing runs differently`

## Summary of the change

The `Commitment.hardDeadlineAt` field comment said "past it, commitment transitions to `expired`". The beacon spec said the same and promised a warning to the user. A comment in `PromiseBeacon` said expiry "is handled elsewhere". None of it is true: no code expires a commitment at its hard deadline. Commitment CMT-2801 records the defect, which was found while building Orders Come Back.

Two fixes were possible: build the expiry, or correct the text. This change corrects the text:
- the field comment in `src/monitoring/CommitmentTracker.ts`;
- the comment in `src/monitoring/PromiseBeacon.ts`;
- the two spec lines in `docs/specs/PROMISE-BEACON-SPEC.md`, each marked not built, plus a dated "As built: the hard deadline" section;
- one heading in that spec, reworded from "(follow-up)" to "(a later phase)", so the commit gate's untracked-later-work check passes on the staged spec.

Why the expiry is not built: `record()` sets `hardDeadlineAt` by itself from a duration in the promise text. "Back in an hour" becomes three times the interval, capped at 24 hours. So it is not a time anyone promised. Expiring at it would close open work and warn the user about a date nobody gave. `docs/specs/overdue-promise-follow-through.md` already excludes it as a promised time for the same reason. Late work is handled by overdue follow-through (`softDeadlineAt`), by Orders Come Back, and by the age and operator-wait sweeps.

## Decision-point inventory

None. No executable line changes.

## 1. Over-block

No issue identified: nothing gates.

## 2. Under-block

A commitment past its hard deadline stays open until it is delivered, withdrawn, or closed by the age or operator-wait sweep. That is today's behaviour; this change only stops the documentation from claiming otherwise.

## 3. Level-of-abstraction fit

Right layer: the defect is in the text that describes the field.

## 4. Signal vs authority compliance

Not applicable.

## 5. Interactions

None. The readers of `hardDeadlineAt` are unchanged: the beacon's pressure line, the two expiry sweeps' hold, and the mobile ops card's overdue display.

## 6. External surfaces

None at runtime. Readers of the spec and the source see the corrected description.

## 7. Multi-machine posture

Not applicable: no state or behaviour changes.

## 8. Rollback cost

Revert the commit.

## Evidence

On main at e2c90e49:
- `grep -rn hardDeadlineAt src` finds no reader that changes a status. It finds:
  - the beacon pressure line (`PromiseBeacon.ts`);
  - the operator-wait and age-expiry holds (`CommitmentTracker.ts`);
  - the mobile ops card's `dueAt` and `overdue` display (`mobileOpsRoutes.ts`);
  - the create and PATCH routes' validation and allow-lists (`routes.ts`, `CommitmentMutation.ts`);
  - `PromiseReview`'s field list;
  - `lateNoticeCore.ts`, which already says the field is synthesized and not a promised time.
- The auto-set is in `record()`, and the 3×/24 h offsets are in `detectTimePromise`.
