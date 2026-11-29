# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A one-time recovery tool for the Conversations sync group. When the group has to be started fresh, for example after machines were removed from it by hand, the agent can now start a fresh group with every current machine and re-create every conversation group the owner made, so the owner does not rebuild them.

It is off unless `multiMachine.conversationGraph.ownerRecreateEnabled` is true, and even then nothing happens without one approval from the owner's own paired phone. The approval is a new kind in "Changes to approve" in the Instar app, confirmed with Face ID on the exact plan: a short summary, then one line per group with its title and its main conversation. A dashboard PIN, a chat approve code, a computer, or a phone paired by PIN or by another agent cannot approve it. A genesis hold, set on every machine before any old folder moves, refuses to start any new Conversations group except the run's own, under that stored and re-verified approval.

The work is split into small steps run on each machine (`instar graph-recreate <step>`): hold, build-plan, open-intake, send-plan, propose, stay-down, recheck-source, set-aside, config, clear-stay-down, close, undo, reset and status. Set-aside, config and undo refuse while the server runs. An overrun of the stay-down window undoes every step before the server starts again. After a machine has started on the new config, undo needs an explicit rollback, which keeps the fresh data beside the old. Every mutation is written to a preparation journal first, fenced so a paused worker cannot act after a newer one took over, and reversible exactly. Old folders and secrets are set aside, never deleted. While a machine is set aside, a short stay-down marker keeps the supervisor from restarting its server. The plan is sent from the machine that can read the old titles to the lease holder over a new machine-authenticated route, sealed to the holder's key, accepted once and only from the machine the preparation named. The run itself re-verifies the approval before each change, re-creates each group in four steps, resumes after a crash without a second start or a duplicate step, and reports the groups it re-created and the ones it skipped, with the reason.

## What to Tell Your User

Nothing changes unless your Conversations sync group needs a fresh start. If it does, I can re-create all the groups you set up, after one approval on your phone with Face ID. You see exactly which groups will be re-created before you approve, and the old data is kept, not deleted.

## Summary of New Capabilities

New trust kind `graph-owner-recreate` (device carrier only, lifetime 24 hours) and stored record `recreate-approval`. Genesis hold file `state/graph-genesis-hold.json`, checked in `ConversationGraphDefault.createPublication`. Machine route `POST /api/graph-owner-recreate/plan`. Agent routes `POST` and `GET /internal/graph-owner-recreate/run` and `GET /internal/graph-owner-recreate/approver-check`. CLI `instar graph-recreate <step>`. Supervisor stay-down marker `state/server-stay-down.json` (at most 15 minutes). Config key `multiMachine.conversationGraph.ownerRecreateEnabled` (default off).
