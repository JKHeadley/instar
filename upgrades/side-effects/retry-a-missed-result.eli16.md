# Pick up a finished check after a missed reply

When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.

If the extra request also misses, it adds no failure, extends no period of silence and cannot end the attempt. The next regular request is due a minute after the first missed request. The coordinator checks every thirty seconds, so recognizing a truly lost run can take about a minute and a half longer than before. A delayed coordinator can take longer still.

The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

To undo the change, revert it.
