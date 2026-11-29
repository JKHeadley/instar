---
title: Local Verify peer drain (take a test machine aside without losing its run)
---
To take a Local Verify test machine aside for your own work (a hand-run test, maintenance) without throwing away the check it is running, drain it on that machine: it then accepts no new verify run, failed-file diagnosis or borrowed-helper slice, and the check it already holds finishes and counts as usual. Never remove a busy machine from the coordinator's `monitoring.localVerify.peers` list for this: removing it abandons its run, and the coordinator re-offers work about a second after a run ends, so waiting for the end loses the race. The drain lives on the machine itself, so it holds whichever machine is coordinating and whatever version it runs.

```
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:{{port}}/local-verify/peer-drain -d '{"minutes":30,"reason":"exclusive window for a hand-run test","requestedBy":"your-session-name"}'
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/local-verify/peer-drain
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:{{port}}/local-verify/peer-drain -d '{"lift":true}'
```

Call it on the machine you are draining (it refuses calls through the tunnel). `minutes` (1 to 10080) or `until` (ISO, within 7 days) sets an end; with neither it drains until lifted. The answer shows `holdsRun` (the check still running), `busyReasons` (anything else using the machine) and `windowOpen`: your window starts when `windowOpen` is true. A drain does not stop a machine's own local runs if that machine holds the coordinator lease (the answer says so). A drained machine shows `slotBusy: true` and a `draining` field in `GET /local-verify/peer-status`, and a coordinator's main-arbitration request to it is turned down like any other offer.
