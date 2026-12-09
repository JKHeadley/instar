<!-- bump: patch -->
## What Changed
Stored Secret Drop copies now age out even when `secrets.persistDrops` is false. Since SEC-157, a stored copy older than 24 hours is removed at route start and on each new submission, but both sweeps ran only while persistence was on. An agent that switched persistence off kept every copy stored before the switch on disk past the 24-hour limit. The retrieve route never returned those copies, because it reads no stored copy while persistence is off, but they stayed encrypted on disk with no end date. Now the route-start sweep runs whenever a secret store file already exists. A submission with persistence off also sweeps an existing store and still stores nothing new. Neither sweep ever creates a store or key.

## What to Tell Your User
Nothing changes for you. If secret saving was ever switched off on this agent, secrets saved before that are now cleared once they are a day old, like every other saved secret.

## Summary of New Capabilities
No new capability.

## Evidence
On main, `createRoutes` with `persistDrops: false` skipped `sweepExpiredDurableDrops`, so a seeded copy 25 hours old stayed in the store, and a submission on that agent left it too. Two new integration cases in `tests/integration/secret-drop-store-first.test.ts` seed an expired and a fresh copy. They check that route start and a submission with persistence off remove the expired copy, keep the fresh one, and store nothing for the new submission. The existing case "consumes an ephemeral submission without creating a vault or key" still covers the no-store path.
