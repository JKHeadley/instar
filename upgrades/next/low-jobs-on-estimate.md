# Low-priority jobs run again when usage is only estimated

<!-- bump: patch -->

## What Changed

When an agent cannot read its real usage, it estimates it from local files. With an estimate only, every low-priority job was refused, for as long as the estimate lasted, which can be weeks. Now one low-priority job an hour may start. A full 5-hour limit still stops everything.

## What to Tell Your User

If some of your low-priority jobs never ran, they will now run, one an hour and later than planned while your usage can only be estimated.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Three reports from agents name low-priority jobs that had never started while the estimate stood at 200 percent for days. A test with such an estimate shows a job refused at first and started later, and the next one an hour after it.
