# Side-Effects Review — Group: green-PR auto-merge is on by default, and a merge at an unarmed head stops merging

**Version / slug:** `group-green-pr-automerge-fleet-default`

**Change class:** capability — ladder: entry: monitoring.greenPrAutoMerge

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| `monitoring.greenPrAutoMerge` defaults to on for every agent and leaves the action-bearing dark list. The watcher is still built only on the single pinned development agent with an instar checkout, and arms only with that agent's own `expectedGhLogin`. A merge at a head it did not arm sets the rollback stop, tries to disarm the other armed pull requests and ends the tick. In dry-run it only records what it would do. | green-pr-automerge-fleet-default.md | Not run yet. No test has run on any machine for this revision; the tests run in the pipeline's booked turn. |

One change, so the member record carries the full review: its eight answers, UX impact, review history and limits. Governing spec: docs/specs/green-pr-automerge-fleet-rung.md (Tier 2).

## Decision points
- **Base:** one commit on main 0b338524.
- **Who may merge:** `greenPrBootDecision` builds the watcher only where the agent is a development agent, its namespace is the pinned one and an instar checkout is found. Any other agent gets no watcher.
- **When merging stops:** an exact comparison of the merged head with the armed head, both read from GitHub. A missing final head counts as unexpected, so it stops.
- **Saved settings:** a saved value is never changed on update; only an agent with no saved value gets the new default.

## Self-action
unbounded-self-action: none added. The new automatic action is a stop: one rollback latch per pass and one disarm attempt per other armed pull request, with no retry loop. If the stop cannot be saved to disk, the process stops its own tick loop and refuses every later merge or arm until a restart, and the alert says merging resumes then. Only the operator's PIN releases this automatic stop once it is saved.

## Signal vs authority
The only authority added is to stop merging. The default adds no merge authority on its own, because arming still needs the per-agent login on the single pinned development agent.

## Multi-machine posture
A stop holds on the machine that set it. It is written to the replicated journal, but no machine reads its peers' stops yet, the same as on main, so a machine that takes over the lease is not stopped by it, and the alert says so. A stop that could not be saved holds only in that process. Config defaults apply per machine on update.

## Rollback cost
Not a plain revert: that would remove the single-agent rule while the saved `true` stays on disk. Roll back with a forward change that sets the default to false and keeps `greenPrBootDecision`. For one agent, set `monitoring.greenPrAutoMerge.enabled` to false, or use the rollback stop on the machine that is merging.

## Seen before

- **Searched:** merged-at-unexpected-head, haltMerging, greenPrAutoMerge fleet, deliberate-fleet-default
- **Found:** pull request 1131 put this switch on the action-bearing dark list; the mergerunner auto-arm handoff spec made a merge at an unexpected head an audited signal without a stop
- **Differs:** this takes the switch off that list, turns the signal into an automatic stop, and leaves every saved value alone

## Second-pass review

**Reviewer:** reviewer subagent (non-author Claude agent), 20 Dec 2026, static review against the source. First read: concern, two false claims (a stop reaching every machine; a failed save stopping the watcher). The first was corrected in the text, the second in the code. Second read of the whole correction: code and tests sound; four further false sentences, all fixed. No test was run.
