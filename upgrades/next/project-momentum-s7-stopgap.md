# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S7 of Project Momentum step 1: the stopgap hand-over, Codex turn ends and receiver-side wake dedupe (docs/specs/project-momentum-registry-additions.md §5.3, §6, §7). It is off by default.

- **Stopgap routes**, bearer only, mounted before the `:key` routes:
  - `GET /work/projects/momentum/enrolled` returns the enrolled projects, or `{enabled: false, keys: []}` while off.
  - `GET /work/projects/momentum/coverage` returns the lease heartbeat's age and each enrolled project's next assessment and how overdue it is, in this server's milliseconds.
  - `POST /work/projects/:key/momentum/wake-request {idleStartMs, alreadyWoken?}` is planned entirely on the server. It uses the matching open episode, opens one only when the newest assessment is a stall and no turn is running, or records the stopgap's direct wake as the episode's sent attempt. It answers 503 while off.
- **Heartbeat:** the lease holder's Momentum pass writes a `momentum-state` heartbeat on the agent key at the end of each pass.
- **Codex turn ends** (`MomentumCodexTurnEnds.ts`, `projectMomentumCodexCapture.ts`): each running Codex topic session's rollout is found through a read-only lookup of the inbound delivery store's database (`MomentumRolloutLookup.ts`; the certified store itself is unchanged). Its `task_complete` records feed the same turn-end queue through a per-file cursor.
- **Receiver-side dedupe** (`MomentumWakeLedger.ts`): the Chief of Staff inject executor drops a wake whose id was already delivered, or a second wake for the same episode within five minutes. Wakes are recorded only once delivered.
- **The stopgap change** to Echo's own home is in `.instar/scripts/project-wall-idle-check.py`, outside this repository. It reads the two lists and only observes healthy enrolled projects. Otherwise it claims, then wakes directly, logging first when the claim can't be recorded. It sends an hourly stale-coverage note.

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that takes over nudging stalled projects from the old 15-minute idle checker. The old checker steps back for each project Momentum is handling, and steps in again if Momentum goes quiet. Codex sessions are now covered too, and a project never gets the same nudge twice. It stays switched off until the rest is built and tested.

## Summary of New Capabilities

- `GET /work/projects/momentum/enrolled`, `GET /work/projects/momentum/coverage`, `POST /work/projects/:key/momentum/wake-request`. All three are off by default and bearer only.

## Evidence

- tests/unit/MomentumStopgapBridge.test.ts: enrolled keys, coverage, wake-request planning on both sides of the stall rule, markers.
- tests/unit/MomentumCodexTurnEnds.test.ts: first look at the end, each turn once after commit, partial lines, replaced files.
- tests/unit/MomentumWakeLedger.test.ts: duplicate ids, the episode window, undelivered wakes not recorded, unmarked text.
- tests/unit/MomentumRolloutLookup.test.ts: against the real store: the spawn delivery bound after the start is found, another incarnation never is, no store is no rollout.
- tests/unit/projectMomentumCaptureRuntime.test.ts: applying wake requests, Codex capture into the queue, the heartbeat on the lease holder only.
- tests/integration/project-momentum-stopgap-routes.test.ts: the three routes over HTTP: bearer, off, incomplete union, the stall rule, malformed input.
- tests/unit/ProjectMomentumRecords.test.ts: the heartbeat record.
- tests/e2e/project-momentum-alive.test.ts: the production wiring through AgentServer: the read route, enrolled, coverage and a wake request alive with the flag on; 503 and an empty list with it off; bearer required.
