# The rollout record names who decides, and idle dispatch polling says so

**Change class:** correction — corrects: observed: the record of the rollouts pointed to a code change for three features although an operator still had to decide, and the server reported active polling for dispatches although polling was off or had no address — surface: the record that says whether a feature can reach more agents, and the startup log with the status of the polling for dispatches

These two small changes share no file and are tested together.

A feature can meet all its measured goals while a person still has to say yes. For three features the record now names that person instead of pointing to a change of the program. The record for the spend by account says that the usage ledger has to come first. No setting changes.

An agent keeps its history of dispatches even when it has nowhere to look for new ones. Until now it said at the start that it was looking. When polling is off or the address is missing, it now says so and starts no timer. The history stays available.

To undo both, revert the change.

## The rollout record names who has to decide

Measurements can meet a target while a decision is still outstanding. The rollout record now identifies the operator review needed for the usage ledger, decision attribution and transfer of work between machines. The account breakdown depends on the ledger. No setting changes.

For example, a usage report might have collected enough clean readings while the person responsible for it still needs to check how it looks on a phone and on a larger screen. The record now puts that review on the usage ledger itself. The breakdown by account has its own measurements and needs the ledger to reach everyone first.

A person reading the results should check the next action as well as the measurements. A passing measurement tells you how the feature performed during the observation period. It cannot give consent for a wider rollout. The existing observation periods continue without starting over.

To undo the change, revert it.

## An agent no longer says it polls for dispatches when it does not

An agent can keep its dispatch history even when it has nowhere to check for new dispatches. When polling is off or the address is missing, the startup log now says polling is off. The agent keeps the saved history available and skips the initial and recurring checks.

Previously, the computer could schedule regular checks and say that polling had started even when those checks would have nothing to do. That made it hard to tell whether the agent was actually looking for new work. It also meant waking up periodically just to discover that the service was unavailable.

If you already use the service and have an address set, the agent still checks for new work. Asking it to start a second time does not schedule another set of checks. If polling is disabled, you can still look back at saved records without turning it on. The change leaves the rules for accepting a dispatch as they were.

To undo the change, revert it.
