# Check how many workers the Laptop can spare

After the test helper restarts, its status used to show an empty capacity reading until someone sent it work. The test coordinator needs that reading before it sends a job.

The coordinator can ask the helper for a fresh reading while it is idle. The helper checks current CPU use, battery, memory pressure, and its existing pause settings. The request leaves the sandbox stopped. A test still goes through the usual checks when it starts.

A reading of zero means the helper cannot spare any workers at that moment. The coordinator can wait until the Laptop is quieter and ask again. If the owner pauses the helper or the computer is under memory pressure, the current checks still stop work from starting.

The ordinary status page keeps showing the last reading from work already attempted. The coordinator can explicitly request the new check when preparing a trial. This helps tell the difference between a computer that is too busy to help and a helper that just restarted and has yet to take its first reading.
