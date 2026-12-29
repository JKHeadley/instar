- **Harm:** Building the project metrics list repeatedly read the same progress history and could delay other requests.
- **Smallest change:** Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.
- **Left out on purpose:** The change saves repeated reads. Calculating the result for each project still takes time.

# Side-Effects Review — Group: read progress once per project metrics list

**Version / slug:** `group-project-metrics-list-read`

**Change class:** correction — corrects: observed: Building the project metrics list repeatedly read the same progress history and could delay other requests. — surface: People checking project metrics and people using the same agent while it prepares the page.

## Summary of the change

Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.

## Composition

The single member is upgrades/side-effects/project-metrics-list-read.md, with its plain record upgrades/side-effects/project-metrics-list-read.eli16.md and its release fragment upgrades/next/project-metrics-list-read.md.

## Decision-point inventory

Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.

## 1. Over-block

The existing access checks and the choice of projects on each computer stay in place.

## 2. Under-block

The change saves repeated reads. Calculating the result for each project still takes time.

## 3. Level-of-abstraction fit

Simplest sound route: The existing access checks and the choice of projects on each computer stay in place.

## Framework generality

Read progress once per project metrics list.

## 4. Signal and authority

The existing access checks and the choice of projects on each computer stay in place. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The test compares each list with individual project views, changes a milestone, checks a later asynchronous read and covers paused projects. The existing route and startup tests cover the owner check and service wiring.

## 6. External surfaces

People checking project metrics and people using the same agent while it prepares the page.

## 7. Multi-machine posture

An owner still sees the local project title for a peer result. A peer requesting local measurements receives only the projects measured on the answering computer. The shared history never crosses a request boundary.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Share the first progress read across the projects in each metrics list and keep each project’s calculation separate. Before the change, five live requests per view took a median of 1.32 seconds for the overview and 1.39 seconds for the local view. The server recorded six pauses of at least a second on this route in half an hour, totaling 8.9 seconds. On a disposable copy, each list read the journal once instead of 43 times. After warming up both versions, we alternated versions and compared three trials per version per view. All twelve answers matched field by field within each view. Median processor time fell from 1,028 to 86 ms for the overview and from 1,006 to 81 ms for the local view. Elapsed time fell from 841 to 67 ms and from 821 to 64 ms respectively. These figures cover the journal comparison. Live requests also read real metric files and may contact other computers. We will measure both live views again after installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. On a disposable copy, the overview and local responses each used one journal read and matched their previous results field by field. To be looked at after the installation: both response times and pauses of at least one second.

## Evidence pointers

tests/unit/ProjectMetricsService.test.ts, tests/e2e/project-metrics-alive.test.ts. Before the change, five live requests per view took a median of 1.32 seconds for the overview and 1.39 seconds for the local view. The server recorded six pauses of at least a second on this route in half an hour, totaling 8.9 seconds. On a disposable copy, each list read the journal once instead of 43 times. After warming up both versions, we alternated versions and compared three trials per version per view. All twelve answers matched field by field within each view. Median processor time fell from 1,028 to 86 ms for the overview and from 1,006 to 81 ms for the local view. Elapsed time fell from 841 to 67 ms and from 821 to 64 ms respectively. These figures cover the journal comparison. Live requests also read real metric files and may contact other computers. We will measure both live views again after installation.

## Seen before

- **Searched:** src/server/ProjectMetricsService.ts, src/server/projectListMomentum.ts, src/server/workProjectsRoutes.ts
- **Who calls it:** People checking project metrics and people using the same agent while it prepares the page.
- **Reused:** Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.
- **Not used:** The change saves repeated reads. Calculating the result for each project still takes time.

## Constitution check

The review checked 113 standards and raised two questions.

- Rule 116. The simplestRobustRoute reuses the project list's existing read mechanism. The first project that needs history loads it. Other projects using that same reader share the snapshot while calculating their own milestones. Filtering happens first. Different readers have separate entries. The synchronous list builder clears access in a finally block, including on failure, so a later task reads fresh data. A longer cache would need invalidation after every journal change.
- Rule 71. The before and after comparison and full answer checks are complete on a disposable copy. The live check requires installation. App Performance owns that check under S2362 and will repeat five requests each for the overview and local scope, compare their medians with 1.32 and 1.39 seconds, and count pauses of at least one second over half an hour. The pause log combines both scopes. The release team will receive the result even if live response times show no improvement.

## Second-pass review

**Reviewer:** Claude Builder One
**Verdict:** PASS on the code.

The reviewer verified that both list methods filter first, the reader stays the same across projects, and a later task cannot retain a previous read. The local response still includes paused projects measured here.

App Performance checked the warm-up, the full response comparisons and the timings independently against the recorded trials and approved the measurement for 0e81edb4.

Claude Builder One also verified that the new HTTP case exercises both views and that the move to 9aff83e3 preserved the production change.
