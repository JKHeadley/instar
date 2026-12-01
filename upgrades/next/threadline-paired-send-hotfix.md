# Temporary Verified Threadline Sends

## What Changed

The update makes the guarded route available by default on single-machine agents. An agent that uses a machine pool needs a separate owner decision that explains the possibility of a former sender using old permission after a failover. It lets an agent send ordinary encrypted Threadline messages on an existing authenticated thread to the exact key in a verified pairing. The sender still needs a recorded owner policy permitting the operation. Instar checks pairing and policy again at dispatch. Unknown peers and restrictive settings continue through the existing controls.

## What to Tell Your User

Once the pairing and owner approval are verified, the agent can send ordinary messages to that peer under the existing policy. Pairing and approval can still be revoked.

## Summary of New Capabilities

A verified Threadline send path binds an existing verified conversation to the paired recipient and checks the current owner decision at dispatch.

## Evidence

The candidate passed focused pinned-transport and trust-policy unit tests, HTTP integration tests and the production type check. The attended rollout must check that both agents actually receive the test messages.
