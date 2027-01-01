# The project list says what comes next in each project: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 the project list gave the last report of a project and the time of its next check, but nowhere the step that comes next — surface: the project list on the web dashboard and its answer to the phone apps

Tier 1. Runtime file: src/server/workProjectsRoutes.ts, src/server/projectMomentumWatch.ts, src/server/workProjectActions.ts, src/server/routes.ts and four files in dashboard/console. Test file: tests/unit/work-projects-read.test.ts, tests/unit/console-project-rows.test.ts, tests/integration/work-door-project-actions.test.ts and tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** The project list tells how a project stands and when it is looked at again. What happens next was missing. Whoever wanted to know had to open the project, read its last report and guess, and a decision that waited for them was one more tap away.
- **Smallest change.** Each project under way gets one line with its next step: a decision that waits for the person, otherwise the nearest step of the plan that the progress page already shows.
- **Left out on purpose.** The step is not guessed from a report, and no session has to write anything new. The phone apps receive the step in the same answer but do not draw it yet. That is a separate piece with its own order, and the request behind this change stays open until the line is seen there too. A step from the plan is plain words, because a plan has no card to open. A paused or finished project says nothing about a next step.
- **Over-block and under-block.** Nothing is refused that was allowed before.
- **Failure.** If the board or the plan cannot be read, the line is left out. The list itself, its states and its cards are the same as before.
- **Does the server wait?** The plan is read once for a whole list and kept as long as the list itself. Nothing else is waited for.
- **Layer and authority.** No new authority. A project or a topic the reader may not see gives no step, and this is asked again for every answer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The board and the plan are the ones the list and the progress page already read. If the board cannot be read completely, the list leaves the step out instead of naming a wrong one.
- **External surfaces.** The project list on the web dashboard: one line in each project under way.
- **Rollback.** Revert the commit. The line is gone; no stored data changes.
- LIVE: on with the installation

## Seen before

- **Searched:** the project list, its answer to the phone, the work board, the progress page and its plan, and the page that opens a card.
- **Found:** the progress page already chooses the nearest step of a plan and says its day. The work board already knows which cards wait for the person.
- **Used again:** that choice, the rule for the day in one shared place instead of two copies, the board as the person sees it, and the existing address of a card.

## Constitution check

One completed run on 31 December 2026 at 14:30 Pacific, 113 standards, 3 possible points. Two changed the text, one is kept:

- **A step whose day has passed (Judgment Within Floors):** kept. The page that watches the plans already calls such a step overdue, and that is unchanged. This line answers what comes next and uses the same choice as the progress page, so both show the same step. Nothing is closed or forgotten because a day has passed.
- **The phone apps (No Deferrals):** changed. The paper now says that the apps' part is a separate piece with its own order, and that the request behind this change stays open until the line is seen there too.
- **The simplest robust route (Occam's Razor):** changed. The text now names the start, the end and the limits.

## Framework generality

The step comes from the server’s own records, so it is the same whichever program runs the agent’s sessions.
