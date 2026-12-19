## What Changed

Local Verify names each run's lane temp folders after the run. When a run is stopped part-way, the next run's start-of-run cleanup removes its folders as soon as no process belongs to that run and none uses the folder, instead of waiting four hours. A folder whose run is alive, or whose state cannot be read, is kept.

## What to Tell Your User

Test runs that are stopped part-way no longer leave temporary folders filling the disk for hours; they are cleaned up when the next run starts.

## Summary of New Capabilities

None to configure.

## Evidence

On 18 December four stopped runs on the Studio left about ten folders each, removed by hand. The focused screen of this change passed on the Mini: unit 2172/2172, integration 107/107, end-to-end 71/71, type check clean.
