# Side-Effects Review — a message to a name that is no agent fails at send time

**Version / slug:** `send-to-unknown-agent-fails-at-send-time`
**Date:** `2026-12-08`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message fa0fa3e2`

## Summary of the change

`MessageRouter.routeCrossAgentLocal`: when `to.agent` is not in the running list, it now also checks the whole registry (any status). A name with no registry entry at all is set to `failed` with `failureReason: "unknown-agent"`, reported through the existing `reportTerminalFailure` (the sender's delivery notice), and not written to the drop folder. `sendMessage` returns `delivered: false` plus a plain notice for that case, so the existing route rule answers 502. A registered agent that is stopped or stale still gets the drop, as before. Named harm prevented: a wrong or missing message to a person's work, here a hold or restore notice that vanished while the sender was told "queued" (Chief ba6cf1f1, rung 6).

## Decision-point inventory

- `routeCrossAgentLocal`, unregistered name: drop becomes fail. Signal: the machine-wide agent registry, the same source that already chose drop versus POST.

## 1. Over-block

An agent whose registry entry was pruned (stale for over an hour, or a stale entry under a temp path) now gets a refusal instead of a drop. The sender is told at send time and can resend once the agent is running, so nothing is lost silently. Before, such a drop was read only if that agent started again.

## 2. Under-block

A name registered as some other agent still drops; that is correct addressing. Messages already sitting in drop folders are untouched.

## 3. Level of abstraction

The check sits where the drop decision was already made, using the same registry read, so there is one place that decides.

## 4. Signal vs authority

The registry is the same authority the router already used. No new judgment is added.

## 5. Interactions

`reportTerminalFailure` is the existing failure-notice path used for cross-machine failures. The route's 502 rule (`phase === "failed" && delivered === false`) already exists for cross-machine failures; same-agent no-session failures keep answering 201 with their notice, unchanged.

## 6. External surfaces

`POST /messages/send` to an unknown agent name answers 502 instead of 201. Callers that check the status now see the failure, which is the point.

## 7. Rollback cost

Revert the one block in `routeCrossAgentLocal` and the one branch in `sendMessage`. No state, config or migration is involved.

## Tests

- Unit `message-router.test.ts`: an unknown agent fails with `unknown-agent` and the notice; a session name in `to.agent` gets the exact fix in the notice.
- Unit `a2a-local-route-signed-envelope.test.ts`: the registry stand-in now honors the status filter; a stopped target still drops with its signature; a never-registered name fails with no drop and no POST.
- Integration `messaging-routes.test.ts`: the route answers 502 with the notice.
- E2E `messaging-multi-agent.test.ts`: the offline drop-and-pickup test registers the offline agent as stopped. `messaging-lifecycle.test.ts`: its liveness sends address its own agent.

## Second-pass review

One non-author review, harm-only (Chief rule: one round, real harm only). Gap Fixes (echo-gap-fixes-go-live), message fa0fa3e2, 22:52 PT: CONCUR at tree 4dbb7a7d, no real harm. Read: the change runs only in routeCrossAgentLocal (same machine, to.agent not the local agent), so cross-machine and same-agent sends are untouched; a registered stopped agent still drops; a pruned entry now gets a 502 with a notice while the sender still holds the text, so nothing is lost silently; reportTerminalFailure goes to the sending session or the origin machine, never to a person. Noted, not a harm: if the registry read ever returned empty, every same-machine send to another agent would fail loudly instead of dropping, which is the safe side.
