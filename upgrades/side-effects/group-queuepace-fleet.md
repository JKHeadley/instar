# Side-Effects Review — Group: queue pace on for every agent

**Version / slug:** `group-queuepace-fleet`

**Change class:** capability — ladder: entry: queuePace

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Queue pace, the measure-only hourly ledger, is on when `queuePace.enabled` is missing; only an explicit `false` turns it off; its development-only list entry is removed | queuepace-fleet.md | docs/specs/queuepace-fleet.md; docs/specs/queue-pace.md (fleet step of the maturation plan); CMT-5088 |

This group has one member. It names its reviewer and records its decision points and rollback.

## Decision points
- **Base:** written on main 2e7a8659, after the adapter fix #4759 and the tuner rule #4778 landed. It merges cleanly onto main 9bd27506, which added only a release commit.
- **Scope:** the resolver, the development-only list, the ladder entry, one in-place CLAUDE.md sentence refresh, comments, six test files, the spec and its records.
- **Tier:** declared 2. Risk floor 2, from migration and rollback signals.
- **Reviewers:** one read-only, non-author Claude reviewer on 2026-12-19: CONCERN, then CONCUR after the fixes. An outside model (gpt-6.3-astra) read the spec on 2026-12-19 and found no design issue in its last two reads. This composition: Echo Ladder Operations, independent non-author, asked for one fix on revision 2 (the guidance must tell the two 503 answers apart) and gave source composition PASS on revision 3 (patch 00fbc4a9, tree d55bda67 on main 9bd27506, 2026-12-19 07:41 PT). Static reads only; runtime tests and type checking come from the screen.

## Self-action
unbounded-self-action: none; none added. The ledger measures. The tuner stays off and notices stay dry-run by default, and the tuner keeps its daily limit where an operator has turned it on.

## Signal vs authority
Queue pace is a signal. It adds no authority to block or allow.

## Multi-machine posture
Each machine measures its own queues; `GET /queue-pace?scope=pool` is the merged read.

## Rollback cost
One agent: `queuePace.enabled: false` and a restart. The fleet: revert the commit; nothing is saved to configs. An existing agent's CLAUDE.md keeps one refreshed sentence, so a lasting revert should reverse it too.

## Seen before

- **Searched:** all 183 open PRs by file, a PR text search on queue pace, and the merged history of the queue pace source files (2026-12-19).
- **Found:** #2481 shipped queue pace for development agents; #4759 and #4778 fixed its counting and tuner rules.
- **Differs:** the first change that turns it on for the fleet.

## Second-pass review

**Reviewer:** one read-only, non-author Claude reviewer, 2026-12-19. First verdict CONCERN: the new `shippedOn.ref` was longer than the ladder parser allows. Fixed, and **CONCUR** on recheck. It did not read two later test additions or the last spec wording. Composition: Echo Ladder Operations, independent non-author, source composition PASS on revision 3, 2026-12-19 07:41 PT, including those two test additions. The verdict covers source only.
