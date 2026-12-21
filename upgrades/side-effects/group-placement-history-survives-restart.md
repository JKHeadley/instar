# Side-Effects Review — Group: placement history survives a restart

**Version / slug:** `group-placement-history-survives-restart`

**Change class:** correction — corrects: observed: account placement records still waiting in memory were lost on an orderly restart, because the server never stopped the placement history log, and an empty flush could leave later records waiting — surface: each placement record is written at once in the background, and an orderly shutdown writes what is left before the server ends

## Summary of the change

The placement history writes each record in the background and finishes at an orderly shutdown. Tier 1.

## Composition

The single member is upgrades/side-effects/placement-history-survives-restart.md, with its plain record upgrades/side-effects/placement-history-survives-restart.eli16.md and its release fragment upgrades/next/placement-history-survives-restart.md.

## Decision-point inventory

- `AccountChoiceShadowLog.record` — modify — asks for a background write.
- `AccountChoiceShadowLog.stop` — modify — waits until nothing is left to write, and marks a clean stop only if no write failed.
- Server shutdown — add — one step, `account-choice-shadow`.

## 1. Over-block

None. The log only observes.

## 2. Under-block

A crash can still lose the last records; the next start marks it.

## 3. Level-of-abstraction fit

The log finishes its own writes. The server only tells it when to stop.

## 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment, threshold or model call.

## 5. Interactions

The step runs after the HTTP server and before the databases close, under the existing shutdown deadline.

## 6. External surfaces

None. The file format is the same.

## 7. Multi-machine posture

Machine-local. Each machine keeps its own history.

## 8. Rollback cost

Revert the commit.

## Conclusion

A small correction to an observing log. No live run.

## Evidence pointers

tests/unit/window-aware-placement.test.ts, with four new cases.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `AccountChoiceShadowLog`, `accountChoiceShadow` and its clean marker.
- **Found:** 2026-11-22, #3408 (added the placement history), 2026-11-27, #4017 (the first version of this fix, open and never tested to the end) and 2026-12-20, #4872 (a recreated session keeps its account; it does not change how the history is written).
- **Differs:** this is #4017 on current main with two corrections from its review: the stop waits for a follow-up write, and it waits for the start-up reset of the clean marker. #4017 can be closed when this lands.

## Second-pass review

**Reviewer:** Jobs and Projects, independent reviewer

The reviewer held two versions: the stop did not wait for a follow-up write after a failed one, and a stop without records could write its marker before the start-up reset removed the old one. Both were corrected with tests, and the reviewer passed the result. This version has the same source and tests on a newer main.
