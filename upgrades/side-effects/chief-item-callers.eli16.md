# The Chief of Staff's Sessions Can Use the Item Calls Again

**Change class:** correction — corrects: observed: on the live server on 2026-12-21 an ordinary session that recorded a protective classification got 403 place-bound-session-required, and the project-question route refused a session in its own conversation — surface: the Chief of Staff, reviewer and project sessions can record classifications, reviews, designations, move notices, reports and project questions

## What this is

A project can have "done" items that a person must judge. Some of them are really measurements, such as "the retest passes twice". A recent change lets the Chief of Staff hand those to agents, after another session has looked at them, while personal choices stay with the owner.

## What went wrong

The server checks who is calling before it writes anything. It looked for a special limited key. Only sessions that serve people with restricted access carry one. The ordinary sessions that do this work, the Chief of Staff's own included, carry the agent's full key, so the server turned all of them away. The tests did not show it, because they gave the server a made-up session with the right key.

## What changes

An ordinary session now also tells the server which session it is, with the id and name it received when it was started. The server checks that both belong to one session that is running right now, and looks up that session's conversation in its own records. The session cannot say which conversation it works in. If anything does not match, the server refuses, as before.

One limit stays: these sessions share one key, so one session could send another's id and name. The owner gets a notice when an item moves, and one tap brings it back.

## How to undo it

Revert the change. The calls are then refused again. No setting and no stored data changes.

## Seen before

- **Searched:** the history of the two route files and of the caller check in src/core/trustJourney/prDescriptionCallerBinding.ts
- **Found:** the description route already matches a caller's id and name to a running session
- **Differs:** this uses the same check for the Chief of Staff calls, and adds the conversation from the server's registry

## What to decide

No action is needed from the owner.
