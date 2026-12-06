# Feedback status cache measurement

## Summary

Tier 1. Replace the feedback executor status route's synchronous cache walk with a bounded, coalesced asynchronous scan. Keep the numeric depsCacheBytes field and add depsCacheSizeState so clients can tell whether the estimate is usable.

## Effects and evidence

- The first response is immediate with pending state and zero bytes. The last successful byte count survives stale, incomplete or unavailable refreshes. Without a complete count the state qualifies the reported bytes.
- One refresh owns each cache at a time. It limits elapsed time, entry count and depth, and ignores symlinks. A stalled filesystem call can outlast the time budget. The scan starts no further descent once the budget expires, and concurrent status reads do not create further scans.
- Rebuild and eviction invalidate the measurement. External changes are observed on the next refresh after the freshness window. Measurement never changes the cache or grants authority to start or stop work.
- The focused coverage checks byte counts, missing paths, symlinks, elapsed time and entry bounds, failed refresh backoff, and an HTTP health request while the status scan is suspended.
- Roll back by reverting this change. There is no migration or persistent state. Frameworks share the same executor status path.
