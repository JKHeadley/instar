# Include shared milestones in project checks: side effects

**Change class:** correction — corrects: observed: The project watch could miss a recorded next step when it was kept only in the shared milestone record. — surface: the coverage reading for project milestones

Tier 1. Runtime file: src/server/projectMomentumWatch.ts, projectMomentumStopgapRoutes.ts and routes.ts. Test file: tests/e2e/project-momentum-alive.test.ts, tests/integration/project-momentum-stopgap-routes.test.ts, tests/unit/project-momentum-watch.test.ts.

- **Harm removed.** The project watch could miss a recorded next step when it was kept only in the shared milestone record.
- **Smallest change.** The watch reads the shared record once and uses its next step when the project has no open step of its own. It keeps the source of the proposal separate from the source of the goal.
- **Left out on purpose.** The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.
- **Over-block and under-block.** Projects in conversations with other readers are omitted from the watch. If the audience of even one conversation cannot be determined, the whole watch reports unknown and manual checks continue. A computer without the shared file reports that it could not read it.
- **Failure.** Projects in conversations with other readers are omitted from the watch. If the audience of even one conversation cannot be determined, the whole watch reports unknown and manual checks continue. A computer without the shared file reports that it could not read it.
- **Does the server wait?** The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.
- **Layer and authority.** The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Projects in conversations with other readers are omitted from the watch. If the audience of even one conversation cannot be determined, the whole watch reports unknown and manual checks continue. A computer without the shared file reports that it could not read it.
- **External surfaces.** A proposed milestone can now appear in project checks without a second entry. You still decide whether to accept a proposal.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The coverage reading for project milestones uses this change after the next update.

## Seen before

The project watch could miss a recorded next step when it was kept only in the shared milestone record.

## Constitution check

The review checked 113 standards and raised four points.

Team posture. The coverage reader has no grant to show a shared milestone to every participant of a conversation. A known restricted conversation contributes no row, key or count to this watch. This does not change the separate list of enrolled projects.

A partial count would look complete when an audience lookup fails. The watch returns unknown with a general reason in that case. It can still distinguish missing and unreadable data when audiences are known.

The existing scheduled check continues and reads the source again on the next pass. While its coverage is unknown, the team continues its manual check. The change gives no new authority to contact anyone.

Simplest robust route. Use the active roster and one read of shared milestones. Prefer an open project step, and use the shared step only when needed. Stop with a read-only result. No duplicate store, new loop, enrollment or wake is needed.

## Framework generality

The coverage reading for project milestones.
