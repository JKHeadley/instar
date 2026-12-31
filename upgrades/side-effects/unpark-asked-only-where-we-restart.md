# You are asked to unpark a project only if your agent may start it again: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 the Needs-you list asked the owner to unpark a project that the agent may not start again — surface: the row about a parked project in the Needs-you list

Tier 1. Runtime file: src/core/ChiefOfStaffLoop.ts, dashboard/console/needs-model.js. Test file: tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/needs-read.test.ts, tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** On 31 December 2026 the Needs-you list said that a project “is parked after 3 restarts without progress. Unpark it or close it.” The agent may not start this project again by itself. Unparking would have changed nothing, and the owner had nothing to decide.
- **Smallest change.** One value in the server’s answer and one condition in the list. The server names a project that the agent may not start again. The list asks to unpark only the others. No new setting, address or store.
- **Left out on purpose.** The setting that names the projects, the counting of restarts, the project page, and the question whether a project outside that setting should count its restarts at all.
- **Over-block and under-block.** Over-block and under-block: when a row shows or not.
- **Failure.** If the value is missing or is not a clear “no”, the row shows as before.
- **Does the server wait?** No. The server adds one value to an answer it already gives. No reading and no model call is added.
- **Layer and authority.** None is added and none is taken away. The agent may start exactly the same projects as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that answers uses its own setting. The setting is the same kind of value the project tracker reads there today. Nothing is copied between computers.
- **External surfaces.** The rows “is parked after … restarts without progress” and “hit its weekly restart limit” in the Needs-you list, and the number at its top.
- **Rollback.** Reverting the commit brings back the row. No stored data changes.
- LIVE: on with the installation

## Seen before

- **The summary note** of the project tracker already asks to unpark only a project the agent may start again. The list now follows the same rule.
- **A project the agent may start again** is asked about as before, also when the owner has resumed or reopened it.
- **An older server** does not send the new value. Then the list asks as before.
- **A question that waits for the owner** in a stopped project still shows.
- **What the owner has to do:** nothing.

## Constitution check

The check was run on 31 December 2026, against 113 standards, in one completed run. The run named two points; both are answered here.

- **A missing value shows the row.** Kept. An older server does not say whether the agent may start the project again. Leaving the row out on no evidence could hide a question that is really open. It ends when that server is updated.
- **Each computer uses its own setting.** True, and so today: the tracker decides by that same setting whether it starts a project again, and its own note asks by it. If two computers are set differently, their lists can differ in this row. This change does not bring the settings together; it makes the list agree with what the answering computer would really do.

## Framework generality

The answer comes from the agent’s own server and its own setting. It is the same whichever program runs a session.
