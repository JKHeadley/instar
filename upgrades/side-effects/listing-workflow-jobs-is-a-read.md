# Listing the jobs of a workflow run needs no approval: side effects

**Change class:** correction — corrects: observed: on 23 December 2026 a lookup of the jobs of a workflow run was held for an approval — surface: the approval check for connected tools

Tier 1. Runtime file: src/data/effect-kinds.ts. Test file: tests/unit/connector-read-effects.test.ts, tests/unit/connector-read-hook-migration.test.ts, tests/unit/trust-journey-change-a.test.ts and tests/integration/trust-governed-effects-routes.test.ts.

- **Harm removed.** An agent that only wanted to see the jobs of a workflow run was stopped and an approval was requested. This was seen on 23 December 2026. The name of the tool contains the word run, and the check took it for starting something.
- **Smallest change.** Add the two registered spellings of this one lookup to the list of exact read tools. The server and the generated hook use the same list.
- **Left out on purpose.** No general exception for names that contain run. Starting, repeating and cancelling a workflow, names that only look similar and the same name from another service still need the usual approval.
- **Over-block and under-block.** A lookup that should pass could still be held only if the connector used a third spelling. None is known.
- **Failure.** If the server cannot be reached, a computer that already uses the shared trust record still refuses even an exact read, as before.
- **Does the server wait?** No. The check is a lookup in a fixed list in memory.
- **Layer and authority.** The list decides one thing: that this exact name is a read. It gives no right to act. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every computer gets the same list with the new version. The hook is written anew at each update. No state is shared or changed.
- **External surfaces.** One request for approval fewer. No new message, page, setting or route.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: one agent looks at the jobs of a run and no approval request appears.

## Seen before

- **Searched:** the read list, the hook that is generated from it, earlier changes to it and the tests that name this lookup.
- **Found:** #3700 made connector reads independent of the agent framework, and #5001 added the schedule lookup in the same way, by one exact name.
- **Difference:** the job list of a workflow run was not in the list. The same pattern is used again.

## Constitution check

One completed run on 1 January 2027, 113 standards, two possible points:

- **An exact name taken as proof of a read (Verify the State, Not Its Symbol):** not changed. The server decides before the call runs, so at that moment the name and its service are what it can see. Both names stand in the registered tool list of the GitHub connector, where this tool lists the jobs of a run. The same name from another service is still held. All other reads in this list are recognized in the same way.
- **Starting, repeating and cancelling a run still need approval (Sign-off is kept for a short, fixed list):** right as a question, but not part of this change. These three were held before, and this change neither adds nor widens a stop. It removes one. Whether a repeat that can be undone should still ask is recorded for the review of approvals that may not be needed.

## Framework generality

The rule works on the tool name and is the same for every agent framework.
