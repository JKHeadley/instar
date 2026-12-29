- **Harm:** The project watch could miss a recorded next step when it was kept only in the shared milestone record.
- **Smallest change:** The watch reads the shared record once and uses its next step when the project has no open step of its own. It keeps the source of the proposal separate from the source of the goal.
- **Left out on purpose:** The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.

# Side-Effects Review — Group: include shared milestones in project checks

**Version / slug:** `group-shared-project-milestones`

**Change class:** correction — corrects: observed: The project watch could miss a recorded next step when it was kept only in the shared milestone record. — surface: the coverage reading for project milestones

## Summary of the change

The watch reads the shared record once and uses its next step when the project has no open step of its own. It keeps the source of the proposal separate from the source of the goal.

## Composition

The single member is upgrades/side-effects/shared-project-milestones.md, with its plain record upgrades/side-effects/shared-project-milestones.eli16.md and its release fragment upgrades/next/shared-project-milestones.md.

## Decision-point inventory

- The watch reads the shared record once and uses its next step when the project has no open step of its own. It keeps the source of the proposal separate from the source of the goal.
- The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.

## 1. Over-block

Projects in conversations with other readers are omitted from the watch. If the audience of even one conversation cannot be determined, the whole watch reports unknown and manual checks continue. A computer without the shared file reports that it could not read it.

## 2. Under-block

The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.

## 3. Level-of-abstraction fit

Simplest sound route: The watch reads the shared record once and uses its next step when the project has no open step of its own. It keeps the source of the proposal separate from the source of the goal.

## Framework generality

The coverage reading for project milestones.

## 4. Signal and authority

The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.

## 6. External surfaces

A proposed milestone can now appear in project checks without a second entry. You still decide whether to accept a proposal.

## 7. Multi-machine posture

Projects in conversations with other readers are omitted from the watch. If the audience of even one conversation cannot be determined, the whole watch reports unknown and manual checks continue. A computer without the shared file reports that it could not read it.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A proposed milestone can now appear in project checks without a second entry. You still decide whether to accept a proposal. The cases cover a step without a goal, unreadable records, a private conversation, an unavailable audience check and earlier conversations folded into a visible active project.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The separate enrollment list and heartbeat are unchanged. A row establishes neither a completed check nor a wake. Reading the watch cannot close work, send a message or write a milestone.

## Evidence pointers

tests/e2e/project-momentum-alive.test.ts, tests/integration/project-momentum-stopgap-routes.test.ts, tests/unit/project-momentum-watch.test.ts. The cases cover a step without a goal, unreadable records, a private conversation, an unavailable audience check and earlier conversations folded into a visible active project.

## Seen before

The project watch could miss a recorded next step when it was kept only in the shared milestone record.

## Constitution check

The review checked 113 standards and raised four points.

Team posture. The coverage reader has no grant to show a shared milestone to every participant of a conversation. A known restricted conversation contributes no row, key or count to this watch. This does not change the separate list of enrolled projects.

A partial count would look complete when an audience lookup fails. The watch returns unknown with a general reason in that case. It can still distinguish missing and unreadable data when audiences are known.

The existing scheduled check continues and reads the source again on the next pass. While its coverage is unknown, the team continues its manual check. The change gives no new authority to contact anyone.

Simplest robust route. Use the active roster and one read of shared milestones. Prefer an open project step, and use the shared step only when needed. Stop with a read-only result. No duplicate store, new loop, enrollment or wake is needed.

## Second-pass review

**Reviewer:** Claude Builder Three

**Verdict:** PASS on the code and the revised test assertions.

Claude Builder Three reviewed the code. Project Momentum, Project Metrics and Jobs and Projects checked precedence, visibility and missing information. The changed paths and added and removed lines match between c5d6f2c1 and 24634aff. Other lines in routes.ts changed between bases.
Claude Builder Three also passed 91f15603 and 657d10e1. Two cases now assert that the watch contains projects before they read them. Only these test assertions changed.

Eight cases fail on their assertions without the change. Two more fail inside the matcher because the old response omits the watch field. The cases about the earlier assessment and folding earlier topics therefore do not count as proof. The three local voice tests listed in the run were skipped because the voice program was unavailable, as on the unchanged branch.
