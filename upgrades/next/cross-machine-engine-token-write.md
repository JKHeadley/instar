# Engine changes across machines

## What Changed
An authenticated API engine change can check for its existing verified conversation-operator record on another registered machine. The execution machine applies the profile using its normal restart path. Replies are signed and bound to the exact Telegram forum, thread and fresh request; no operator identity is copied or promoted.

## What to Tell Your User
A conversation's engine can be changed when the trusted operator record is on another reachable computer. You do not need to send another message just to establish the same record on each computer. If the record cannot be verified, the change is refused and your settings remain unchanged.

## Summary of New Capabilities
No new user action. Existing API engine controls can find their required record across the agent's registered machines.

## Evidence
Regression tests cover the original missing-local-record refusal, request and reply signatures, conversation scope, forged or replayed answers, assertions, corrupt stores, unavailable peers, shared mutation authorization and two real AgentServers over HTTP. Verification results are recorded in the side-effects artifact.
