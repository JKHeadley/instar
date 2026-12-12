---
title: Give a ready verification group the coordinator slot
---
To give the coordinator a short chance to take a screened group before routine main verification, set `monitoring.localVerify.routineMainDispatch` to an object with `enabled: true`, the group's pull request number as `groupPr`, and its imminent ready time as `expectedReadyAt` in ISO format. Use this only for a group the line steward has nominated. The five-minute wait is bounded by the existing main-health deadlines. Main repair, baseline checks and deliberate reruns keep their normal priority. Set `enabled` to `false` to turn it off at the next scheduling decision. This setting is read live and starts off.
