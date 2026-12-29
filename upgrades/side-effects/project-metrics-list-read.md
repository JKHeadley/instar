# Read progress once per project metrics list: side effects

**Change class:** correction — corrects: observed: Building the project metrics list repeatedly read the same progress history and could delay other requests. — surface: People checking project metrics and people using the same agent while it prepares the page.

Tier 1. Runtime file: src/server/ProjectMetricsService.ts, src/server/projectListMomentum.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/ProjectMetricsService.test.ts, tests/e2e/project-metrics-alive.test.ts.

- **Harm removed.** Building the project metrics list repeatedly read the same progress history and could delay other requests.
- **Smallest change.** Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.
- **Left out on purpose.** The change saves repeated reads. Calculating the result for each project still takes time.
- **Over-block and under-block.** The existing access checks and the choice of projects on each computer stay in place. The change saves repeated reads. Calculating the result for each project still takes time.
- **Failure.** If a project has no definition, its view still says it has no measurements. When the journal cannot be read, the existing milestone logic leaves the affected dates unknown. The next request tries again.
- **Does the server wait?** The change introduces no new network request or timer.
- **Layer and authority.** The existing access checks and the choice of projects on each computer stay in place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** An owner still sees the local project title for a peer result. A peer requesting local measurements receives only the projects measured on the answering computer. The shared history never crosses a request boundary.
- **External surfaces.** People checking project metrics and people using the same agent while it prepares the page.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

## Seen before

- **Searched:** src/server/ProjectMetricsService.ts, src/server/projectListMomentum.ts, src/server/workProjectsRoutes.ts
- **Who calls it:** People checking project metrics and people using the same agent while it prepares the page.
- **Reused:** Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.
- **Not used:** The change saves repeated reads. Calculating the result for each project still takes time.

## Constitution check

The review checked 113 standards and raised two questions.

- Rule 116. The simplestRobustRoute reuses the project list's existing read mechanism. The first project that needs history loads it. Other projects using that same reader share the snapshot while calculating their own milestones. Filtering happens first. Different readers have separate entries. The synchronous list builder clears access in a finally block, including on failure, so a later task reads fresh data. A longer cache would need invalidation after every journal change.
- Rule 71. The before and after comparison and full answer checks are complete on a disposable copy. The live check requires installation. App Performance owns that check under S2362 and will repeat five requests each for the overview and local scope, compare their medians with 1.32 and 1.39 seconds, and count pauses of at least one second over half an hour. The pause log combines both scopes. The release team will receive the result even if live response times show no improvement.

## Framework generality

Read progress once per project metrics list.
