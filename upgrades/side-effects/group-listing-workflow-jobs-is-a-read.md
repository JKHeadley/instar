- **Harm:** An agent that only wanted to see the jobs of a workflow run was stopped and an approval was requested. This was seen on 23 December 2026. The name of the tool contains the word run, and the check took it for starting something.
- **Smallest change:** Add the two registered spellings of this one lookup to the list of exact read tools. The server and the generated hook use the same list.
- **Left out on purpose:** No general exception for names that contain run. Starting, repeating and cancelling a workflow, names that only look similar and the same name from another service still need the usual approval.

# Side-Effects Review — Group: listing the jobs of a workflow run needs no approval

**Version / slug:** `group-listing-workflow-jobs-is-a-read`

**Change class:** correction — corrects: observed: on 23 December 2026 a lookup of the jobs of a workflow run was held for an approval — surface: the approval check for connected tools

## Summary of the change

Two exact tool names join the list of reads: mcp__codex_apps__github__fetch_workflow_run_jobs and mcp__codex_apps__github_fetch_workflow_run_jobs. The hook on each computer is generated from the same list.

## Composition

The single member is upgrades/side-effects/listing-workflow-jobs-is-a-read.md, with its plain record upgrades/side-effects/listing-workflow-jobs-is-a-read.eli16.md and its release fragment upgrades/next/listing-workflow-jobs-is-a-read.md.

## Decision-point inventory

Whether a tool call only reads is decided by exact name before any word in the name is looked at. Two names are added to that decision. All other names keep the path for unknown actions.

## 1. Over-block

Unknown spellings of a harmless lookup are still held. This is on purpose: a name is added only when it stands in the registered tool list.

## 2. Under-block

A tool with exactly this name that did something else would pass. The name belongs to the registered GitHub connector, and the same name from another service is still held.

## 3. Level-of-abstraction fit

Simplest sound route: The list of exact reads is the place that both the server and the hook already use. A rule about the word run would let actions through.

## Framework generality

The rule works on the tool name and is the same for every agent framework.

## 4. Signal and authority

The list decides one thing: that this exact name is a read. It gives no right to act. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

An existing test used this lookup as an example of a held call. It now uses opening a pull request, so the refusal stays covered by a real write. Settings for standing approvals do not change.

## 6. External surfaces

One request for approval fewer. No new message, page, setting or route.

## 7. Multi-machine posture

Every computer gets the same list with the new version. The hook is written anew at each update. No state is shared or changed.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

One harmless lookup no longer stops an agent or reaches a person. On the code before the change four planned cases fail on their assertions: the shared list, both spellings of the lookup, and the HTTP case that expects no request and no message. All four pass with the change.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change removes a needless stop. It starts no action and adds no retry.

## Evidence pointers

tests/unit/connector-read-effects.test.ts, tests/unit/connector-read-hook-migration.test.ts, tests/unit/trust-journey-change-a.test.ts and tests/integration/trust-governed-effects-routes.test.ts. On the code before the change four planned cases fail on their assertions: the shared list, both spellings of the lookup, and the HTTP case that expects no request and no message. All four pass with the change.

## Seen before

- **Searched:** the read list, the hook that is generated from it, earlier changes to it and the tests that name this lookup.
- **Found:** #3700 made connector reads independent of the agent framework, and #5001 added the schedule lookup in the same way, by one exact name.
- **Difference:** the job list of a workflow run was not in the list. The same pattern is used again.

## Constitution check

One completed run on 1 January 2027, 113 standards, two possible points:

- **An exact name taken as proof of a read (Verify the State, Not Its Symbol):** not changed. The server decides before the call runs, so at that moment the name and its service are what it can see. Both names stand in the registered tool list of the GitHub connector, where this tool lists the jobs of a run. The same name from another service is still held. All other reads in this list are recognized in the same way.
- **Starting, repeating and cancelling a run still need approval (Sign-off is kept for a short, fixed list):** right as a question, but not part of this change. These three were held before, and this change neither adds nor widens a stop. It removes one. Whether a repeat that can be undone should still ask is recorded for the review of approvals that may not be needed.

## Second-pass review

**Reviewer:** Identity and Security, December 31, 2026.
**Verdict:** PASS on the code on d103add9 against 81f6b994.

The two exact names share the read list that the server and the installed hook use. Actions and names that only look similar keep their checks. For the second spelling the reviewer relied on the registration evidence of the builder. The reviewer read code and tests and did not run them again. Test receipts and package review are separate.

The code was read on an earlier base. Its own lines are equal on this head, which was compared line by line, so the verdict holds.
