## What Changed

Local Verify accepts up to ten integration shards and eight end-to-end shards per machine. Each shard runs a share of the tests. The defaults remain two and three. The unit test settings are unchanged.

Existing settings in the previous range keep their values. Before upgrading, check for stored values from six through ten for integration or five through eight for end-to-end. A value in those ranges previously selected the default and will now take effect.

## What to Tell Your User

A test machine can now opt into up to ten integration and eight end-to-end shards without changing the default counts.

## Summary of New Capabilities

Operators can try one additional process at a time through the existing monitoring.localVerify.laneShards setting. Check the whole run time, failures, processor use, available memory and swap before keeping a higher count.

## Evidence

On 18 December, the M5 finished #4762 in 18m02s. Integration took 16m36s with five shards. The larger limits make timing experiments possible. The speedup remains unmeasured.
