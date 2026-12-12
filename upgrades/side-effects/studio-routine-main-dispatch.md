# Review of the coordinator's routine main dispatch grace

**Reviewer:** Scaling, non-author, CONCUR on 2eb0627a at 09:05 PT after verifying that both local and peer dispatch respect grace.
**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.enabled

The coordinator has a live, default-off nomination for one group and an optional imminent ready time. A five-minute one-shot grace can leave room for the group. The group must fit inside the existing main-start and health bounds using a 65-minute budget for each full run, including retries and finalization.

- Over-block. A nominated group near the age limit may wait behind main or use an eligible peer. An unavailable protected head, an unknown age or lease, or an unconfirmed forecast leaves normal dispatch in control.
- Under-block. Slow runs can exceed the admission estimates. Existing health checks still run on their own clocks. The feature cannot take an attempt back from a peer or reserve a group that has already started.
- Authority. The live nomination is a placement input, never evidence that the group can merge. The existing coordinator retains eligibility, queue order, lease, and the shared starting and dispatching reservation. See docs/signal-vs-authority.md.
- Interactions. Main repair, an owed baseline and explicit reruns bypass. A main head change cannot renew a grace period against the same completed anchor. Memory and planned-gap admission still apply.
- External surfaces. The coordinator records a bounded grace event and the nominated group start if it occurs within that window. No peer protocol, API or data schema changes.
- Multi-machine behavior. The option acts only on the local slot of the current coordinator. The active grace fences routine main on both dispatch paths, including at the final peer reservation check. Peers can still take eligible changes and cannot duplicate a locally starting entry.
- Rollback. Set the live enabled flag to false. Revert on a normal verifier install to remove the code. Existing configs need no migration.

Mini screen 751 passed the selected tests and TypeScript on 2eb0627a. Lint did not run. The Group C union screen and hooked lint are pending.

## Seen before

Searched: Git history on the Group C base for main dispatch and planned gaps.
Found: #4616 makes dispatch honour a binding planned gap for machine operations.
Differs: this change briefly defers eligible routine main work for a nominated group and checks whether both runs fit the main health budget.
