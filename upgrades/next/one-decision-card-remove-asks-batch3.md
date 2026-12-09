<!-- bump: patch -->

## What Changed

Some server routes asked for a person's approval that nothing ever collected, or kept a PIN step that only re-enabled something the person had switched off. Those asks are gone.

- The external operation gate no longer answers "show-plan". That answer told the agent approval was required, while the hook let the outside call run anyway, so nothing waited for the person. An outside action that needs the person's approval on this path is now refused with a plain reason, and the agent tells the person. Actions the person has set to ask go through the existing approval card, as before. The hook branch that printed "APPROVAL REQUIRED" is deleted from the hook template and the installed hook.
- The "restart" command in the attention topic now answers only senders on the Telegram allowlist when one is set, using the same rule the lifeline uses for its own restart command. That restart cuts through holds, so a member who is not on the list could otherwise restart the server. With no allowlist, nothing changes.
- The early clear of the lease hand-back latch is deleted. The latch is written when a person moves the lead machine by hand, and it already expires on its own. Clearing it early only switched automation back on against that person's choice.
- The PIN route that let a real user take an id reserved for test fixtures is deleted. A profile whose id collides with a test fixture is refused. The fixture set is a handful of exact test ids and two test prefixes, and display names never match.
- The comment on the pin-quarantine re-admit route now says it is housekeeping, not a decision for a person.

## What to Tell Your User

Nothing for you to do. When an outside action needs your approval and I cannot ask for it with a card, I do not run it and I tell you why. Only you (and anyone else you have allowed) can restart my server from the attention topic.

## Summary of New Capabilities

No new capability. The gate's decision now carries `needsPerson: true` when a refusal is only because the person's approval is needed, so a caller that already holds that approval can go ahead.

## Evidence

tests/unit/ExternalOperationGate.test.ts checks that high-risk, approval-required, bulk and model-escalated operations are refused with `needsPerson`, that a configured block is not marked that way, that a refused approval decision carries no plan, and that a model failure still fails closed to a refusal. tests/integration/external-operation-safety-routes.test.ts checks the route's vocabulary and that an approval-required gmail write is refused with `needsPerson` and no plan. tests/e2e/external-operation-action-vocabulary-lifecycle.test.ts checks that a high-risk delete is refused with `needsPerson`. tests/unit/remove-asks-batch3.test.ts checks that "restart" is refused, and no restart request is written, for a sender outside a set allowlist or with no sender id. The lease hand-back route tests check that DELETE on the latch answers 404, even with the PIN, and the latch stays.
