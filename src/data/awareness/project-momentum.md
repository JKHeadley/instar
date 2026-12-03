---
title: Project Momentum keeps every project moving
---
When Project Momentum is on (`projectMomentum.enabled`), each bound project session keeps a milestone tree and records every wait it is in, and the server keeps the project moving: it checks waits often, judges whether a wait is real, runs the project's own checks to prove a step is done, and nudges a stalled session through the Chief of Staff's normal wake path. A project session writes its tree and waits with its own bind token; nothing else may write them:

```bash
curl -s -X POST -H "X-Instar-Bind-Token: $INSTAR_BIND_TOKEN" -H 'Content-Type: application/json' \
  http://localhost:{{port}}/work/projects/<key>/momentum/nodes -d '{"nodeId":"n1","title":"...","result":"...","check":{"type":"pr-merged","spec":"1234"},"target":"2026-12-01T18:00:00Z","forecast":"...","status":"active","confidence":"medium","dependsOn":[],"parentId":null}'
curl -s -X POST -H "X-Instar-Bind-Token: $INSTAR_BIND_TOKEN" -H 'Content-Type: application/json' \
  http://localhost:{{port}}/work/projects/<key>/momentum/waits -d '{"waitId":"w1","objective":"...","accountableParty":"outside-party","reason":"external","holds":["n1"],"evidence":[{"type":"pr","ref":"1234"}],"reviewDeadline":"2026-12-01T00:00:00Z"}'
```

Read a project's view with `GET /work/projects/<key>/momentum`, the priority register with `GET /work/projects/momentum/priorities`, and what Momentum is covering with `GET /work/projects/momentum/enrolled` and `/coverage` (all with the bearer token). When a wake arrives marked `[Project Momentum]`, either record the wait you're in (with its evidence) or continue the next step. A wait's reason is one of `quota-throttle`, `external`, `internal-turn` or `other-evidenced`, and its accountable party one of `owner`, `outside-party`, `other-project`, `shared-resource` or `token-pacing`. A step is done only when its accepted check passes; a session can't mark its own step done. Priorities are the owner's alone: Momentum may suggest changes once a day on one card, and never sets one. The view's `states` say whether every runnable step is held by a real wait (`all-held`: the Chief of Staff shows "All steps waiting" and doesn't restart the project), when a wait was last verified, and which steps read `unknown` after their evidence failed three checks in a row. After linked progress, a second stall the same day is woken an hour after the last wake (`projectMomentum.repeatWakeFloorHours`), not a day later.
