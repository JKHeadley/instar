---
title: Give a ready verification group the coordinator slot
---
To give the coordinator a short chance to take a screened group before routine main verification, set `monitoring.localVerify.routineMainDispatch` to an object with `enabled: true`, the group's pull request number as `groupPr`, and its imminent ready time as `expectedReadyAt` in ISO format. Use this only for a group the line steward has nominated. The five-minute wait is bounded by the existing main-health deadlines. Main repair, baseline checks and deliberate reruns keep their normal priority. Set `enabled` to `false` to turn it off at the next scheduling decision. This setting is read live and starts off.

Set optional `preferredPeerMachineId` to give a configured faster peer up to two seconds to take an ordinary ready change. A group nominated for the coordinator using `groupPr` is exempt from this preference. If the peer is busy or the short offer expires, ordinary local dispatch can resume.

When the policy is enabled and a peer is running a change, use stacked admission against that exact run to start its dependent on the Studio. Independent changes wait in the queue. By default, peer changes also wait while a Studio change runs.

To let one dependent run on the preferred peer while its parent runs on the Studio, keep this policy enabled, configure `preferredPeerMachineId` and set `allowPeerStackOnLocal` to true before stacked admission. Group publication must support stacked review first. The result remains provisional until the parent lands and the verifier confirms the tested tree. To stop new overlaps in this direction, set only `allowPeerStackOnLocal` to false. Disabling the whole policy restores the legacy scheduler.
