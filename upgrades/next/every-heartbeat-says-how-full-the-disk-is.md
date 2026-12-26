# Every heartbeat says how full the disk is

## What Changed

The load report of a machine, sent with every heartbeat and shown in GET /pool under loadReport, now has diskFreeBytes and diskTotalBytes: the free and total space of the disk with the agent home. They are null when they can not be read, and a machine with an older version leaves them out.

## What to Tell Your User

Your agent can see how full the disk of each of its machines is as long as the machine is heard from.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner: the real reading took about one millisecond and gave the total the system gives. With a made-up reading that never ends, the start went on after 3001 milliseconds with the rest of the report, and the next sample did not wait at all. Ten new cases. The real reading gives the numbers of the system; a missing folder and no folder give null; a full disk is a true 0; a reading that makes no sense is null; a reading that never ends lets the start go on and no second one opens beside it; the receiver keeps good numbers and turns bad ones into null; the server gives the agent home at every place; and GET /pool shows real numbers after a start like the real one. These eight are planned to fail without the change. Two are controls: a full disk changes neither the verdict nor the memory flag, and a report from an older version stays without the numbers.
