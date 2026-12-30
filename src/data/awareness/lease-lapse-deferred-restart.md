---
title: Lost lease without a takeover and the lease-lapse record
---
When the machine loses its lease, jobs pause and writes stop. The ordinary role restart check still applies. A durable timestamp limits role restarts to one per 15 minutes.

Every lost lease leaves one episode in `logs/lease-lapse.jsonl` under the state folder: an `open` line with measurements, an `edge` line for each later loss or regain, and one `resolved` line with what happened (`restart`, `resolution`, `recoveryPath`, attempt counts). Read it before guessing why a lease was lost. A high `eventLoop.maxMs` with a long `renewTimer.maxGapMs` is consistent with this machine being frozen; a calm event loop with every peer in `media.peers` failing is consistent with the network path to the other machines. It holds measurements, not a verdict: a field that could not be measured is `null` (unknown), never zero, and `eventLoop.unsampledFromMs` marks the stretch no completed measurement covered. An `open` with no `resolved` is interrupted when a later `boot` line has a different `processId`.
