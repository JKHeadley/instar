# Keep feedback status responsive while measuring its cache

The feedback executor keeps copies of installed dependencies so it can check new reports without reinstalling the same packages for every attempt. Its status response includes the total size of that cache. Until now, calculating that number walked all of the cached files before answering. On a busy disk, that could also delay unrelated requests.

The server now starts one background measurement and answers status immediately. It reports the last complete byte count if one exists and tells the caller whether it is current, stale, waiting for a first measurement, capped by a budget, or unavailable. Several requests arriving together share the same refresh. The measurement reads only the executor's cache, skips symbolic links, and limits its work. A failed or incomplete refresh waits before trying again. A cache rebuild or eviction invalidates the old measurement.

Feedback admission, the work that runs for a report, and eviction policy keep their existing behavior. The cache number gives the operator context and carries no authority over execution.
