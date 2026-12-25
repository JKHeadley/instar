---
title: Give a ready verification group the coordinator slot
---
To give the coordinator a short chance to take a screened group before routine main verification, set `monitoring.localVerify.routineMainDispatch` to an object with `enabled: true`, the group's pull request number as `groupPr`, and its imminent ready time as `expectedReadyAt` in ISO format. Use this only for a group the line steward has nominated. The five-minute wait is bounded by the existing main-health deadlines. Main repair, baseline checks and deliberate reruns keep their normal priority. Set `enabled` to `false` to turn it off at the next scheduling decision. This setting is read live and starts off.

By default, setting `preferredPeerMachineId` gives a faster peer up to two seconds to take an ordinary pull request. If the peer is busy or the offer expires, the coordinator can take the work. A group nominated for the coordinator through `groupPr` is exempt from this preference.

When `reserveOrdinaryForPreferredPeer` is enabled, ordinary pull requests wait for the preferred peer even after those two seconds. Neither the coordinator nor another peer takes over automatically. Main checks, repairs, required local replays and exhausted peer attempts keep their existing routes. The memory restriction on small trial machines still applies.

When this reservation is enabled, a ready main check takes the next free local slot by 45 minutes of uncovered changes. A competing run is budgeted at 65 minutes until its scope is known, so main can take priority sooner. Only the coordinator can advance its independent verification clock. A peer can still report a full main result for the pool. Existing repair and safety checks apply.

When the policy is enabled and a peer is running a change, use stacked admission against that exact run to start its dependent on the Studio. Independent changes wait in the queue. By default, peer changes also wait while a Studio change runs.

To let one dependent run on the preferred peer while its parent runs on the Studio, keep this policy enabled, configure `preferredPeerMachineId` and set `allowPeerStackOnLocal` to true before stacked admission. Group publication must support stacked review first. The result remains provisional until the parent lands and the verifier confirms the tested tree. To stop new overlaps in this direction, set only `allowPeerStackOnLocal` to false. Disabling the whole policy restores the legacy scheduler.

To let one independent change run beside the preferred peer's change, set `secondLaneMachineId` in the same object to the coordinator or another configured peer, with `reserveOrdinaryForPreferredPeer` on. It is off without that field. The second machine takes a change only while the preferred peer is busy, at least two others wait for it, and the change shares no file with those or with the running one. Its finished green lands only between two runs of the preferred peer; until then it waits, and the merge watcher does not land it on its own. Use it for a slower machine while changes really queue, because each such landing makes the preferred peer wait about half a minute. Remove the field to stop it at the next decision.
